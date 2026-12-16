import { LOCALE } from '../../i18n/language'
import { useTripMapDownload } from '../../offlineMap/useTripMapDownload'
import { Icon } from '../Icon'
import { t } from '../../i18n/t'

/**
 * Phones (User's choice 2A from a mock, 2026-10-28): while this trip has no offline map on the device, a line
 * saying so with the download right here, so it's done before losing signal. Gone once downloaded.
 */
export function OfflineMapWarning({ tripId }: { tripId: string }) {
  const { online, area, estimate, progress, error, download, cancel } = useTripMapDownload(tripId)
  if (area !== null || !estimate) return null
  return (
    <section className="logbook-warning small">
      <strong>{t('No offline map on this phone yet')}</strong>
      <span>{t('Download it while you have internet, so the map works in airplane mode.')}</span>
      {progress ? (
        <span className="offline-progress">
          <span>
            {t('Downloading…')} {t('{done} / {total} tiles ({mb} MB)', { done: progress.done, total: progress.total, mb: (progress.bytes / 1024 / 1024).toFixed(1) })}
          </span>
          <span className="progress">
            <span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </span>
          <button type="button" onClick={cancel}>
            {t('Cancel')}
          </button>
        </span>
      ) : online ? (
        <button type="button" className="link logbook-warning-action" onClick={() => void download()}>
          <Icon name="download" size={16} /> {t('Download now (about {n} tiles)', { n: estimate.tiles.length.toLocaleString(LOCALE) })}
        </button>
      ) : (
        <span className="muted">{t('Connect to the internet to download it.')}</span>
      )}
      {error && <span className="error">{error}</span>}
    </section>
  )
}
