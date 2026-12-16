// Deleting with "Undo" (User's picks from a mock, 2026-12-15: M2's confirmation, then M3's bar). A trip is hidden
// at once and really deleted (here, and then from Drive by the sync) only when the bar goes away; smaller things
// (an estimate on the Budget page, 2026-12-16) are deleted at once and put back by Undo.

import { useSyncExternalStore } from 'react'
import { deleteTrip } from './trips'

/** How long "Undo" is offered. */
export const UNDO_MS = 8000

export interface PendingDelete {
  /** Set for a trip: hidden from the lists while it waits. */
  tripId?: string
  name: string
  /** When the bar appeared (Date.now()), for its progress line. */
  since: number
  /** Run when the bar goes away without Undo. */
  commit?: () => Promise<void> | void
  /** Run by Undo (things already deleted put themselves back). */
  restore?: () => Promise<void> | void
}

let pending: PendingDelete | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Shows the bar; `commit` runs after UNDO_MS unless undone. A previous one still waiting is committed now. */
export function scheduleDelete(entry: Omit<PendingDelete, 'since'>): void {
  void commit()
  pending = { ...entry, since: Date.now() }
  timer = setTimeout(() => void commit(), UNDO_MS)
  emit()
}

/** Hides the trip and deletes it after UNDO_MS, unless undone. */
export function scheduleTripDelete(tripId: string, name: string): void {
  scheduleDelete({ tripId, name, commit: () => deleteTrip(tripId) })
}

export function undoDelete(): void {
  clearTimeout(timer)
  const undone = pending
  pending = null
  emit()
  void undone?.restore?.()
}

async function commit(): Promise<void> {
  clearTimeout(timer)
  const done = pending
  pending = null
  if (!done) return
  emit()
  await done.commit?.()
}

// Closing the app while the bar is up: finish it (the user confirmed it already).
window.addEventListener('pagehide', () => void commit())

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePendingDelete(): PendingDelete | null {
  return useSyncExternalStore(subscribe, () => pending)
}
