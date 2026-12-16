import { loadTripData } from '../db/tripData'
import { downloadFile, fileSlug } from '../download'
import { API_KEY_NAMES, storedApiKey } from '../settings'
import { toBackupJson } from './backup'

/** Saves the whole trip as a JSON backup file ("<name>-backup-YYYY-MM-DD.json"), with the API keys when asked. */
export async function downloadTripBackup(tripId: string, includeKeys = false): Promise<void> {
  const data = await loadTripData(tripId)
  if (!data) throw new Error('Trip not found.')
  const date = new Date().toLocaleDateString('en-CA') // Local "YYYY-MM-DD".
  const keys = includeKeys ? Object.fromEntries(API_KEY_NAMES.map((key) => [key, storedApiKey(key) ?? undefined])) : null
  downloadFile(`${fileSlug(data.trip.name, '')}-backup-${date}.json`, await toBackupJson(data, keys), 'application/json')
}
