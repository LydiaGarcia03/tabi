import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type DragEvent } from 'react'
import { dateRange, formatDate } from '../dates'
import { tripDatesText } from '../tripDates'
import { db } from '../db/db'
import { importBackup, parseBackup, type ParsedBackup } from '../export/backup'
import { navigate } from '../router'
import { API_KEY_NAMES, setApiKey } from '../settings'
import { useSyncStatus } from '../sync/sync'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { t, tn } from '../i18n/t'

/**
 * "Import a backup" (User's choice I1 from a mock, 2026-12-15), opened beside "New trip": an area to tap or drop the
 * file onto; then what is in it (name, dates, places, options, photos, keys), whether the trip is already here, and
 * the choices, each saying what it does. Nothing is saved before the last button.
 */
export function ImportBackupSheet({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<{ name: string; backup: ParsedBackup } | null>(null)
  const [error, setError] = useState('')

  async function read(chosen: File | undefined) {
    if (!chosen) return
    setError('')
    try {
      setFile({ name: chosen.name, backup: parseBackup(await chosen.text()) })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Sheet title={t('Import a backup')} onClose={onClose}>
      <div className="import-backup">
        {file ? (
          <ImportPreview fileName={file.name} backup={file.backup} onBack={() => setFile(null)} />
        ) : (
          <ChooseFile onFile={read} />
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </Sheet>
  )
}

function ChooseFile({ onFile }: { onFile: (file: File | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const signedIn = !!useSyncStatus().account

  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    onFile(e.dataTransfer.files[0])
  }

  return (
    <>
      <button
        type="button"
        className={`import-drop${over ? ' over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <Icon name="upload" size={22} />
        <strong className="import-drop-phone">{t('Choose a backup file')}</strong>
        <strong className="import-drop-wide">{over ? t('Drop it here') : t('Drop the backup file here')}</strong>
        <span className="muted small">
          <span className="import-drop-wide">{t('or click to choose it ·')} </span>{t('the .json saved with “Download a backup”')}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = '' // Allow choosing the same file again.
        }}
      />
      <p className="muted small import-note">
        <Icon name="info" size={14} />{' '}
        {signedIn
          ? t('You are signed in with Google: your trips come from Drive by themselves.')
          : t('Signed in with Google (Settings → Account & sync), your trips come from Drive by themselves.')}
      </p>
    </>
  )
}

function ImportPreview({ fileName, backup, onBack }: { fileName: string; backup: ParsedBackup; onBack: () => void }) {
  const { trip, places, options, photos } = backup.data
  // `null` = not on this device.
  const here = useLiveQuery(async () => (await db.trips.get(trip.id)) ?? null, [trip.id])
  const [mode, setMode] = useState<'replace' | 'copy'>('replace')
  const hasKeys = API_KEY_NAMES.some((name) => backup.keys[name])
  const [saveKeys, setSaveKeys] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const days = dateRange(trip.startDate, trip.endDate).length

  async function save() {
    setBusy(true)
    setError('')
    try {
      const tripId = await importBackup(backup.data, here ? mode : 'replace')
      // Keys travel with the trip only when the user included them on export, and are kept when ticked.
      if (saveKeys) for (const name of API_KEY_NAMES) if (backup.keys[name]) setApiKey(name, backup.keys[name]!)
      navigate({ page: 'trip', tripId })
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  if (here === undefined) return null
  return (
    <>
      <div className="import-trip">
        <span className="muted small import-file">
          <Icon name="file" size={14} /> {fileName}
        </span>
        <strong className="import-trip-name">{trip.name}</strong>
        <span className="small">
          {tripDatesText(trip)} · {tn(days, '{n} day', '{n} days')}
        </span>
        <span className="row wrap import-tags">
          <span className="tag">{tn(places.length, '{n} place', '{n} places')}</span>
          <span className="tag">{tn(options.length, '{n} option', '{n} options')}</span>
          {photos.length > 0 && <span className="tag">{tn(photos.length, '{n} photo', '{n} photos')}</span>}
          {hasKeys && <span className="tag import-keys-tag">{t('API keys included')}</span>}
        </span>
      </div>

      {here ? (
        <>
          <p className="warning small import-status">
            <Icon name="warning" size={16} />
            <span>
              <strong>{t('Already on this device.')}</strong>
              {backup.exportedAt && ` ${t('The file was saved on {date}.', { date: formatDate(backup.exportedAt.slice(0, 10)) })}`}
            </span>
          </p>
          <div className="import-choices" role="radiogroup" aria-label={t('What to do')}>
            <label className={`import-choice${mode === 'replace' ? ' active' : ''}`}>
              <input type="radio" name="import-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
              <strong>{t('Replace the one here')}</strong>
              <span className="muted small">{t('The trip here becomes the file\'s: changes made here since the file was saved are lost.')}</span>
            </label>
            <label className={`import-choice${mode === 'copy' ? ' active' : ''}`}>
              <input type="radio" name="import-mode" checked={mode === 'copy'} onChange={() => setMode('copy')} />
              <strong>{t('Keep both')}</strong>
              <span className="muted small">{t('The file\'s trip is added as a copy; the one here stays as it is.')}</span>
            </label>
          </div>
        </>
      ) : (
        <p className="ok-text small import-status">
          <Icon name="check" size={16} /> {t('A new trip on this device.')}
        </p>
      )}

      {hasKeys && (
        <label className="check">
          <input type="checkbox" checked={saveKeys} onChange={(e) => setSaveKeys(e.target.checked)} />
          {t('Save the API keys on this device')}
        </label>
      )}
      {error && <p className="error">{error}</p>}

      <div className="sheet-actions row">
        <button type="button" className="primary" onClick={() => void save()} disabled={busy}>
          {!here ? t('Import') : mode === 'replace' ? t('Replace the trip') : t('Add as a copy')}
        </button>
        <button type="button" onClick={onBack} disabled={busy}>
          {t('Another file')}
        </button>
      </div>
    </>
  )
}

