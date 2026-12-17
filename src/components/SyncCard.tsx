import { LOCALE } from '../i18n/language'
import { useEffect, useState } from 'react'
import {
  refreshQuota,
  resolveConflict,
  signIn,
  signOut,
  syncNow,
  useSyncStatus,
  type ConflictChoice,
  type SyncConflict,
  type SyncStatus,
} from '../sync/sync'
import { useOnline } from '../useOnline'
import { t } from '../i18n/t'

const MB = 1024 * 1024
/** Below this much free space in Drive, warn before it fills up. */
const LOW_SPACE = 500 * MB

/** Settings → Account & sync (Google Drive). */
export function SyncCard() {
  const status = useSyncStatus()
  const online = useOnline()
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  useEffect(() => {
    if (status.account) void refreshQuota()
  }, [status.account])

  return (
    <section className="card sync-card">
      <h2>{t('Account & sync')}</h2>
      {!status.available ? (
        <p className="muted small">{t('Sync is not set up in this build (VITE_GOOGLE_CLIENT_ID is missing).')}</p>
      ) : !status.account ? (
        <>
          <p className="small">
            {t('Sign in with Google to have the same trips on your phone and your computer, and your NAVITIME key on both.')}
          </p>
          <p className="muted small">
            {t("Everything is saved in a hidden Tabi folder in your own Google Drive (Tabi can't see your other files). It uses your Drive storage: about 1–2 MB per trip, plus about 0.2 MB per photo.")}{' '}
            <strong>{t('Make sure your Drive has free space, or syncing stops')}</strong> {t('(nothing is lost: it stays on this device).')}
          </p>
          <p className="muted small">
            {t('The app still works offline; changes are sent when you\'re back online. Trips already on this device are sent to Drive when you sign in.')}{' '}
            <a href={`${import.meta.env.BASE_URL}privacy.html`}>{t('Privacy policy')}</a>
          </p>
          <div className="row">
            <button type="button" className="primary" disabled={!online} onClick={() => void signIn()}>
              {t('Sign in with Google')}
            </button>
            {!online && <span className="muted small">{t('Needs internet.')}</span>}
          </div>
          {status.error && <p className="error small">{status.error}</p>}
        </>
      ) : (
        <>
          <p className="small">
            {t('Signed in as')} <strong>{status.account.email}</strong>
          </p>
          <SyncState status={status} online={online} />
          <DriveSpace quota={status.quota} />
          {status.conflicts.map((c) => (
            <ConflictChoiceBox key={c.tripId} conflict={c} />
          ))}
          <div className="row wrap">
            <button type="button" disabled={!online || status.phase === 'syncing'} onClick={() => void syncNow(true)}>
              {status.phase === 'signin' ? t('Sign in again and sync') : t('Sync now')}
            </button>
            {confirmSignOut ? (
              <>
                <button type="button" className="danger" onClick={() => void signOut().then(() => setConfirmSignOut(false))}>
                  {t('Sign out')}
                </button>
                <button type="button" onClick={() => setConfirmSignOut(false)}>
                  {t('Cancel')}
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmSignOut(true)}>
                {t('Sign out…')}
              </button>
            )}
          </div>
          {confirmSignOut && (
            <p className="muted small">
              {t('This device stops syncing. Your trips stay here and in your Drive; changes made here from now on aren\'t sent.')}
            </p>
          )}
        </>
      )}
    </section>
  )
}

function SyncState({ status, online }: { status: SyncStatus; online: boolean }) {
  let text: string
  if (status.phase === 'syncing') text = t('Syncing…')
  else if (status.phase === 'signin') text = t('Paused: the Google sign-in expired (it lasts about an hour). Sign in again to sync.')
  else if (!online) text = status.pending ? t('Offline: changes made here are sent when you are back online.') : t('Offline.')
  else if (status.pending) text = t('Changes made here are waiting to be sent.')
  else text = status.lastSync ? t('Up to date · last synced {when}', { when: formatWhen(status.lastSync) }) : t('Not synced yet.')
  return (
    <>
      <p className="muted small">{text}</p>
      {status.phase === 'error' && status.error && <p className="error small">{status.error}</p>}
    </>
  )
}

function DriveSpace({ quota }: { quota: SyncStatus['quota'] }) {
  if (!quota) return null
  if (quota.limit == null) return <p className="muted small">{t('Google Drive: unlimited storage.')}</p>
  const free = Math.max(0, quota.limit - quota.usage)
  return (
    <p className={`small ${free < LOW_SPACE ? 'warning' : 'muted'}`}>
      {t('Google Drive: {free} free of {total}', { free: formatSize(free), total: formatSize(quota.limit) })}
      {free < LOW_SPACE && ` — ${t('almost full: syncing may stop. Free some space in your Drive.')}`}
    </p>
  )
}

interface ChoiceInfo {
  choice: ConflictChoice
  label: string
  /** The confirming button: "Yes, keep it". */
  yes: string
  /** What happens, shown under the button. */
  effect: string
  /** Shown before confirming. */
  confirm: string
  danger?: boolean
}

function conflictChoices(name: string, kind: SyncConflict['kind']): ChoiceInfo[] {
  return kind === 'both-changed'
    ? [
        {
          choice: 'device',
          label: t("Keep this device's"),
          yes: t("Yes, keep this device's"),
          effect: t('Use the version on this device. The one in Drive (and on your other device) is replaced.'),
          confirm: t("Keep this device's “{name}”? The version in Drive and on your other device is replaced by it.", { name }),
        },
        {
          choice: 'drive',
          label: t("Keep Drive's"),
          yes: t("Yes, keep Drive's"),
          effect: t('Use the version from your other device. The one on this device is replaced.'),
          confirm: t("Keep Drive's “{name}”? The version on this device is replaced by it.", { name }),
          danger: true,
        },
        {
          choice: 'both',
          label: t('Keep both'),
          yes: t('Yes, keep both'),
          effect: t('Rarely what you want: you end up with two trips, Drive’s version as “(copy)”.'),
          confirm: t("Keep both? You'll have two trips: “{name}” from this device and “{name} (copy)” from Drive. You can delete one later.", { name }),
        },
      ]
    : [
        {
          choice: 'device',
          label: t('Keep it'),
          yes: t('Yes, keep it'),
          effect: t('The trip stays here and is sent to Drive again (it comes back on your other device).'),
          confirm: t('Keep “{name}”? It comes back on your other device too.', { name }),
        },
        {
          choice: 'delete-here',
          label: t('Delete here too'),
          yes: t('Yes, delete here too'),
          effect: t('The trip is deleted from this device as well.'),
          confirm: t("Delete “{name}” from this device too? This can't be undone.", { name }),
          danger: true,
        },
      ]
}

function ConflictChoiceBox({ conflict }: { conflict: SyncConflict }) {
  const [busy, setBusy] = useState(false)
  // Every choice replaces or deletes something: a second tap confirms it.
  const [picked, setPicked] = useState<ChoiceInfo | null>(null)
  const choose = (choice: ConflictChoice) => {
    setBusy(true)
    void resolveConflict(conflict.tripId, choice).finally(() => {
      setBusy(false)
      setPicked(null)
    })
  }
  return (
    <div className="import-conflict">
      <p className="small">
        {conflict.kind === 'both-changed' ? (
          <>
            {t('“{name}” is different on this device and in Drive: it was changed on both devices since the last sync. Usually you keep the version you edited last.', { name: conflict.name })}
          </>
        ) : (
          <>{t('“{name}” was deleted on another device, but it is still here.', { name: conflict.name })}</>
        )}
      </p>
      {picked ? (
        <div className="conflict-confirm">
          <p className="small">{picked.confirm}</p>
          <div className="row wrap">
            <button type="button" className={picked.danger ? 'danger' : 'primary'} disabled={busy} onClick={() => choose(picked.choice)}>
              {busy ? t('Working…') : picked.yes}
            </button>
            <button type="button" disabled={busy} onClick={() => setPicked(null)}>
              {t('Cancel')}
            </button>
          </div>
        </div>
      ) : (
        <ul className="conflict-choices">
          {conflictChoices(conflict.name, conflict.kind).map((info) => (
            <li key={info.choice}>
              <button type="button" className={info.danger ? 'danger' : undefined} onClick={() => setPicked(info)}>
                {info.label}
              </button>
              <span className="muted small">{info.effect}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * MB ? `${(bytes / (1024 * MB)).toFixed(1)} GB` : `${Math.round(bytes / MB)} MB`
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
