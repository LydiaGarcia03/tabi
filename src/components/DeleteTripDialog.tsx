import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import type { Trip } from '../db/model'
import { scheduleTripDelete } from '../db/pendingDelete'
import { downloadTripBackup } from '../export/downloadBackup'
import { useSyncStatus } from '../sync/sync'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { t, tn } from '../i18n/t'

/**
 * "Delete “Japan 2028”?" (User's choice M2 from a mock, 2026-12-15): what goes with it, that it also leaves Drive,
 * and "Download a backup first" (ticked when the trip has bookings or photos). Deleting hides the trip and shows the
 * "Undo" bar (pendingDelete.ts); `onDeleted` then moves away from the trip's pages.
 */
export function DeleteTripDialog({ trip, onClose, onDeleted }: { trip: Trip; onClose: () => void; onDeleted?: () => void }) {
  const signedIn = !!useSyncStatus().account
  const counts = useLiveQuery(async () => {
    const [days, places, options, photos, expenses] = await Promise.all([
      db.days.where('tripId').equals(trip.id).count(),
      db.places.where('tripId').equals(trip.id).toArray(),
      db.options.where('tripId').equals(trip.id).count(),
      db.photos.where('tripId').equals(trip.id).count(),
      db.expenses.where('tripId').equals(trip.id).toArray(),
    ])
    const booked = places.filter((p) => p.booked).length + expenses.filter((e) => !e.dayId && e.booked).length
    return { days, places: places.length, options, photos, booked }
  }, [trip.id])
  // Ticked by default for trips with something hard to redo (bookings, photos); the user's choice wins once made.
  const [backup, setBackup] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const backupFirst = backup ?? (!!counts && (counts.booked > 0 || counts.photos > 0))

  async function remove() {
    setBusy(true)
    setError('')
    try {
      if (backupFirst) await downloadTripBackup(trip.id)
    } catch (err) {
      setBusy(false)
      return setError(t("The backup couldn't be saved, so nothing was deleted: {error}", { error: err instanceof Error ? err.message : String(err) }))
    }
    scheduleTripDelete(trip.id, trip.name)
    onClose()
    onDeleted?.()
  }

  const tags: string[] = counts
    ? [
        tn(counts.days, '{n} day', '{n} days'),
        counts.places > 0 ? tn(counts.places, '{n} place', '{n} places') : '',
        counts.options > 0 ? tn(counts.options, '{n} option', '{n} options') : '',
        counts.photos > 0 ? tn(counts.photos, '{n} photo', '{n} photos') : '',
      ].filter(Boolean)
    : []

  return (
    <Sheet title={t('Delete “{name}”?', { name: trip.name })} onClose={onClose} bottom className="narrow">
      <div className="delete-trip">
        {counts && (
          <p className="row wrap delete-trip-tags">
            {tags.map((tag) => (
              <span key={tag} className="tag">
                {tag}
              </span>
            ))}
            {counts.booked > 0 && <span className="tag ok-tag">{t('{n} booked', { n: counts.booked })}</span>}
          </p>
        )}
        <p className="muted small">
          {signedIn ? `${t('It also leaves your Google Drive, on every device.')} ` : ''}{t('This can\'t be undone after a few seconds.')}
        </p>
        <label className="check delete-trip-backup">
          <input type="checkbox" checked={backupFirst} onChange={(e) => setBackup(e.target.checked)} />
          {t('Download a backup first (.json)')}
        </label>
        {error && <p className="error">{error}</p>}
        <div className="delete-trip-actions">
          <button type="button" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button type="button" className="danger" onClick={() => void remove()} disabled={busy || !counts}>
            <Icon name="trash" size={16} /> {t('Delete trip')}
          </button>
        </div>
      </div>
    </Sheet>
  )
}

