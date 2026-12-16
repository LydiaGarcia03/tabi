import { useState } from 'react'
import { loadTripData } from '../db/tripData'
import { downloadFile, fileSlug } from '../download'
import { downloadTripBackup } from '../export/downloadBackup'
import { toGpx } from '../export/gpx'
import { buildItinerary } from '../export/itinerary'
import { toKml } from '../export/kml'
import { API_KEY_NAMES, storedApiKey } from '../settings'
import { Icon } from './Icon'
import { t } from '../i18n/t'

interface Props {
  tripId: string
  /** Export only this day (no backup button). */
  day?: { id: string; number: number }
  /** A plain card with a title (the trip's Settings page), not a fold. */
  plain?: boolean
}

/** Downloads for offline use: KML/GPX for Organic Maps and, for a trip, the JSON backup. */
export function ExportCard({ tripId, day, plain }: Props) {
  const [error, setError] = useState('')
  const [includeKey, setIncludeKey] = useState(false)
  const hasKey = API_KEY_NAMES.some((name) => storedApiKey(name))

  async function download(kind: 'kml' | 'gpx' | 'backup') {
    setError('')
    try {
      const data = await loadTripData(tripId)
      if (!data) throw new Error('Trip not found.')
      const title = day ? `${data.trip.name} · ${t('Day {n}', { n: day.number })}` : data.trip.name
      const name = fileSlug(data.trip.name, day ? `day ${day.number}` : '')
      if (kind === 'backup') return await downloadTripBackup(tripId, includeKey)
      const itinerary = buildItinerary(data, day && [day.id])
      if (itinerary.points.length === 0) throw new Error('There are no places to export yet.')
      if (kind === 'kml') downloadFile(`${name}.kml`, toKml(title, itinerary), 'application/vnd.google-earth.kml+xml')
      else downloadFile(`${name}.gpx`, toGpx(title, itinerary), 'application/gpx+xml')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const body = (
    <>
      <p className="muted small">
        {t('For offline maps, open the KML file with')} <strong>{t('Organic Maps')}</strong> {t('(free): pins, notes and the drawn routes become a list you can use without internet. Segments not drawn on the map are exported as text only.')}
      </p>
      <div className="row wrap">
        <button type="button" onClick={() => download('kml')}>
          <Icon name="map" size={16} /> {t('Organic Maps (KML)')}
        </button>
        <button type="button" onClick={() => download('gpx')}>
          {t('GPX')}
        </button>
        {!day && (
          <button type="button" onClick={() => download('backup')}>
            <Icon name="save" size={16} /> {t('Backup (JSON)')}
          </button>
        )}
      </div>
      {!day && (
        <p className="muted small">
          {t('The backup has the whole trip, photos included. Import it on another device (Trips → Import a backup) to move or restore it.')}
        </p>
      )}
      {!day && hasKey && (
        <>
          <label className="check">
            <input type="checkbox" checked={includeKey} onChange={(e) => setIncludeKey(e.target.checked)} />
            {t('Include my API keys (Google Maps, NAVITIME) in the backup')}
          </label>
          {includeKey && (
            <p className="warning small">
              {t('The file will contain your keys: keep it private (send it only to yourself) and don\'t share it.')}
            </p>
          )}
        </>
      )}
      {error && <p className="error">{error}</p>}
    </>
  )

  if (plain)
    return (
      <section className="card export-card">
        <h2>{t('Export & backup')}</h2>
        {body}
      </section>
    )
  // The day page: rarely needed, folded and closed by default (User, 2026-10-31).
  return (
    <details className="card disclosure export-card">
      <summary>{day ? t('Export this day') : t('Export & backup')}</summary>
      {body}
    </details>
  )
}
