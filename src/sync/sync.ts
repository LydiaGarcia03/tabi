// Drive sync: each trip is one file in the app's hidden Drive folder (the
// backup format, photos as separate image files), plus a settings file with
// the user's API keys (NAVITIME, Google Maps). The device stays the source of truth: everything works
// offline, and changes are sent/fetched when there is internet and a valid
// sign-in.
//
// Change detection: a hash of each trip's content at the last sync (this
// device) and the Drive file's version at the last sync (other devices).
// Changed on both sides, or deleted on one side and kept on the other, is
// never guessed: the user decides (`conflicts`).

import { useSyncExternalStore } from 'react'
import { db, onTripDataChange } from '../db/db'
import type { OptionPhoto } from '../db/model'
import { loadTripData, type TripData } from '../db/tripData'
import { deleteTrip } from '../db/trips'
import { importBackup, parseBackup, toBackupJsonWithoutImages, type PhotoRef } from '../export/backup'
import { API_KEY_NAMES, loadJson, saveJson, setApiKey, storedApiKey, type ApiKeyName } from '../settings'
import * as drive from './drive'
import { currentToken, forgetToken, GOOGLE_CLIENT_ID, requestToken, revokeToken } from './googleAuth'
import { t } from '../i18n/t'

const STATE_KEY = 'tabi.sync'
const SETTINGS_FILE = 'settings.json'
/** Wait after the last change before sending it (edits come in bursts). */
const DEBOUNCE_MS = 2_000
/** While the app is on screen, look for changes made on other devices this often (1 small request). */
const POLL_MS = 60_000
/** Photo files sent or fetched at the same time. */
const PARALLEL = 4

const tripFileName = (tripId: string) => `trip-${tripId}.json`
const photoPrefix = (tripId: string) => `photo-${tripId}-`
const photoFileName = (tripId: string, photoId: string) => `${photoPrefix(tripId)}${photoId}.jpg`

export interface SyncAccount {
  email: string
  name?: string
}

interface TripSyncState {
  fileId: string
  /** Drive file version when last synced. */
  version: string
  /** Drive file content MD5 when last synced (states saved before it have none). */
  md5?: string
  /** Content hash on this device when last synced. */
  hash: string
}

interface SavedState {
  account: SyncAccount | null
  trips: Record<string, TripSyncState>
  /** `key` = the NAVITIME key of states saved before `keys`. */
  settings?: { fileId: string; version: string; md5?: string; keys?: Partial<Record<ApiKeyName, string>>; key?: string }
  lastSync?: string
  /** Changed on this device since the last sync. */
  pending?: boolean
}

export type ConflictKind = 'both-changed' | 'deleted-on-drive'

export interface SyncConflict {
  tripId: string
  name: string
  kind: ConflictKind
}

export interface SyncStatus {
  account: SyncAccount | null
  /** `signin` = the ~1 hour sign-in expired: tap to sign in again. */
  phase: 'idle' | 'syncing' | 'signin' | 'error'
  error?: string
  lastSync?: string
  pending: boolean
  conflicts: SyncConflict[]
  quota?: drive.DriveAbout['quota']
  available: boolean
}

let saved: SavedState = loadJson<SavedState>(STATE_KEY) ?? { account: null, trips: {} }
let status: SyncStatus = {
  account: saved.account,
  phase: 'idle',
  lastSync: saved.lastSync,
  pending: !!saved.pending,
  conflicts: [],
  available: !!GOOGLE_CLIENT_ID,
}
const listeners = new Set<() => void>()

function save(patch: Partial<SavedState>) {
  saved = { ...saved, ...patch }
  saveJson(STATE_KEY, saved)
}

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch }
  listeners.forEach((listener) => listener())
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => status,
  )
}

// --- Signing in and out ------------------------------------------------------

export async function signIn(): Promise<void> {
  setStatus({ error: undefined })
  try {
    const token = await requestToken()
    const info = await drive.about(token)
    const account = { email: info.email, name: info.name }
    // Another account: what was synced before belongs to that one.
    if (saved.account?.email !== account.email) save({ trips: {}, settings: undefined, lastSync: undefined })
    save({ account, pending: true })
    setStatus({ account, quota: info.quota, lastSync: undefined, pending: true })
    await syncNow()
  } catch (err) {
    setStatus({ phase: 'error', error: message(err) })
  }
}

/** Stops syncing on this device. Trips stay here and in Drive. */
export async function signOut(): Promise<void> {
  await revokeToken()
  save({ account: null, trips: {}, settings: undefined, lastSync: undefined, pending: false })
  setStatus({ account: null, phase: 'idle', error: undefined, conflicts: [], quota: undefined, lastSync: undefined, pending: false })
}

/** Free space in Drive (shown in Settings); quietly skipped without a valid sign-in. */
export async function refreshQuota(): Promise<void> {
  const token = currentToken()
  if (!token || !saved.account) return
  try {
    setStatus({ quota: (await drive.about(token)).quota })
  } catch {
    // Not important enough to report.
  }
}

// --- Syncing -------------------------------------------------------------------

let running: Promise<void> | null = null
let runAgain = false
/** True while sync itself writes downloaded trips (not a change by the user). */
let applyingRemote = false
let debounce: ReturnType<typeof setTimeout> | undefined
/** Changes made on this device in this session (sync's own writes not counted). */
let changeSeq = 0
/**
 * `changeSeq` when every trip here was last compared with what was synced
 * (-1: not yet in this session). While nothing changed since, a sync only asks
 * Drive what changed there, without reading and fingerprinting every trip.
 */
let checkedSeq = -1

/**
 * Syncs now. `fromTap` = the user tapped a button, so an expired sign-in can
 * open Google's window; automatic syncs just report that a sign-in is needed.
 */
export async function syncNow(fromTap = false): Promise<void> {
  if (!saved.account) return
  if (running) {
    // A tap must not be swallowed by an automatic run that stops at "sign in again".
    if (fromTap) return running.then(() => syncNow(true))
    runAgain = true
    return running
  }
  const run = (async () => {
    try {
      do {
        runAgain = false
        let token = currentToken()
        if (!token) {
          if (!fromTap) {
            setStatus({ phase: 'signin' })
            return
          }
          token = await requestToken(saved.account!.email)
        }
        setStatus({ phase: 'syncing', error: undefined })
        const startSeq = changeSeq
        try {
          await syncOnce(token, checkedSeq !== startSeq)
        } catch (err) {
          if (!(err instanceof drive.AuthError)) throw err
          forgetToken()
          setStatus({ phase: 'signin' })
          return
        }
        checkedSeq = startSeq
        // A change made during the run is still to send (its own sync comes after this one).
        const pending = changeSeq !== startSeq
        const now = new Date().toISOString()
        save({ lastSync: now, pending })
        setStatus({ phase: 'idle', lastSync: now, pending })
      } while (runAgain)
    } catch (err) {
      setStatus({ phase: 'error', error: message(err) })
    }
  })()
  // Cleared after the run, never inside it: a run that ends before its first
  // `await` (sign-in expired) would clear `running` before it was even set, and
  // `running` would then stay set forever, ignoring every later sync and tap.
  running = run
  void run.finally(() => {
    if (running === run) running = null
  })
  return run
}

/**
 * `fullCheck` = compare every trip here with what was last synced; without it
 * (nothing changed here since the last check) a trip counts as unchanged here,
 * except one waiting for the user's choice.
 */
async function syncOnce(token: string, fullCheck: boolean): Promise<void> {
  const inConflict = new Set(status.conflicts.map((c) => c.tripId))
  const files = await drive.listFiles(token)
  const byName = new Map(files.map((f) => [f.name, f]))
  const remoteTrips = new Map<string, drive.DriveFile>()
  for (const f of files) {
    const id = /^trip-(.+)\.json$/.exec(f.name)?.[1]
    if (id) remoteTrips.set(id, f)
  }
  const localTrips = new Map((await db.trips.toArray()).map((t) => [t.id, t]))
  const ids = new Set([...localTrips.keys(), ...remoteTrips.keys(), ...Object.keys(saved.trips)])
  const conflicts: SyncConflict[] = []

  for (const id of ids) {
    const local = localTrips.get(id)
    const remote = remoteTrips.get(id)
    const state = saved.trips[id]
    const name = local?.name ?? remote?.appProperties?.tripName ?? t('Trip')

    if (local && remote) {
      if (state && !fullCheck && !inConflict.has(id)) {
        if (await changedInDrive(token, id, state, remote)) await downloadTrip(token, id, remote, byName, 'replace')
        continue
      }
      const localData = (await loadTripData(id))!
      const hash = await contentHash(localData)
      if (!state) {
        // Both sides have it and it was never synced from here (e.g. moved with a backup file).
        const remoteData = parseBackup(await drive.downloadText(token, remote.id))
        if ((await contentHash({ ...remoteData.data, photos: [] }, remoteData.photoRefs)) === hash) {
          setTripState(id, { fileId: remote.id, version: remote.version, md5: remote.md5Checksum, hash })
        } else conflicts.push({ tripId: id, name, kind: 'both-changed' })
        continue
      }
      const localChanged = state.hash !== hash
      const remoteChanged = await changedInDrive(token, id, state, remote)
      if (localChanged && remoteChanged) conflicts.push({ tripId: id, name, kind: 'both-changed' })
      else if (localChanged) await uploadTrip(token, localData, hash, remote.id, byName)
      else if (remoteChanged) await downloadTrip(token, id, remote, byName, 'replace')
    } else if (local) {
      if (state) conflicts.push({ tripId: id, name, kind: 'deleted-on-drive' })
      else {
        const localData = (await loadTripData(id))!
        await uploadTrip(token, localData, await contentHash(localData), undefined, byName)
      }
    } else if (remote) {
      if (state && !(await changedInDrive(token, id, state, remote))) await deleteRemoteTrip(token, id, remote, byName)
      // New from another device, or changed there after being deleted here (kept: nothing is lost).
      else await downloadTrip(token, id, remote, byName, 'replace')
    } else {
      setTripState(id, null)
    }
  }

  await syncSettings(token, byName.get(SETTINGS_FILE))
  setStatus({ conflicts })
}

/**
 * Whether the other device changed the trip's file since this one last synced.
 * Drive's `version` also goes up with changes nobody made, which made every
 * edit here look like a conflict ("changed on both"): the content decides —
 * its MD5, or (states saved before the MD5 was kept) the downloaded content
 * compared with what was last synced. A false alarm just updates the state.
 */
async function changedInDrive(token: string, tripId: string, state: TripSyncState, remote: drive.DriveFile): Promise<boolean> {
  if (state.version === remote.version) return false
  if (state.md5 && remote.md5Checksum) {
    if (state.md5 !== remote.md5Checksum) return true
  } else {
    const remoteData = parseBackup(await drive.downloadText(token, remote.id))
    if ((await contentHash({ ...remoteData.data, photos: [] }, remoteData.photoRefs)) !== state.hash) return true
  }
  setTripState(tripId, { ...state, version: remote.version, md5: remote.md5Checksum })
  return false
}

/** What "keep" means for each side of a conflict. */
export type ConflictChoice = 'device' | 'drive' | 'both' | 'delete-here'

export async function resolveConflict(tripId: string, choice: ConflictChoice): Promise<void> {
  if (!saved.account) return
  setStatus({ error: undefined })
  try {
    const token = currentToken() ?? (await requestToken(saved.account.email))
    const files = await drive.listFiles(token)
    const byName = new Map(files.map((f) => [f.name, f]))
    const remote = byName.get(tripFileName(tripId))
    if (choice === 'delete-here') {
      await withRemoteWrites(() => deleteTrip(tripId))
      setTripState(tripId, null)
    } else if (choice === 'drive' && remote) {
      await downloadTrip(token, tripId, remote, byName, 'replace')
    } else {
      // "Keep both": Drive's version comes in as a copy, this device's version stays and is sent.
      if (choice === 'both' && remote) await downloadTrip(token, tripId, remote, byName, 'copy')
      const localData = await loadTripData(tripId)
      if (localData) await uploadTrip(token, localData, await contentHash(localData), remote?.id, byName)
    }
    setStatus({ conflicts: status.conflicts.filter((c) => c.tripId !== tripId) })
    await syncNow(true)
  } catch (err) {
    setStatus({ phase: 'error', error: message(err) })
  }
}

async function uploadTrip(
  token: string,
  data: TripData,
  hash: string,
  fileId: string | undefined,
  byName: Map<string, drive.DriveFile>,
): Promise<void> {
  const tripId = data.trip.id
  // Photos first: a trip file never points to images that aren't there yet.
  // Photos never change (replacing one gives it a new id), so each is sent once.
  const keep = new Set(data.photos.map((photo) => photoFileName(tripId, photo.id)))
  await inParallel(
    data.photos.filter((photo) => !byName.has(photoFileName(tripId, photo.id))),
    (photo) => drive.uploadFile(token, { name: photoFileName(tripId, photo.id), content: photo.image }),
  )
  const file = await drive.uploadFile(token, {
    fileId,
    name: tripFileName(tripId),
    content: new Blob([toBackupJsonWithoutImages(data)], { type: 'application/json' }),
    appProperties: { tripName: data.trip.name },
  })
  setTripState(tripId, { fileId: file.id, version: file.version, md5: file.md5Checksum, hash })
  const removed = [...byName].filter(([name]) => name.startsWith(photoPrefix(tripId)) && !keep.has(name))
  await inParallel(removed, ([, f]) => drive.deleteFile(token, f.id))
}

async function downloadTrip(
  token: string,
  tripId: string,
  remote: drive.DriveFile,
  byName: Map<string, drive.DriveFile>,
  mode: 'replace' | 'copy',
): Promise<void> {
  const { data, photoRefs } = parseBackup(await drive.downloadText(token, remote.id))
  const localPhotos = new Map((await db.photos.where('tripId').equals(tripId).toArray()).map((p) => [p.id, p.image]))
  // Only photos this device doesn't have yet are downloaded, a few at a time (order kept).
  const images = await inParallel(photoRefs, async (ref) => {
    const file = byName.get(photoFileName(tripId, ref.id))
    return localPhotos.get(ref.id) ?? (file ? await drive.downloadBlob(token, file.id) : null)
  })
  const photos: OptionPhoto[] = photoRefs.flatMap((ref, i) => {
    const image = images[i]
    return image ? [{ ...ref, image }] : []
  })
  await withRemoteWrites(() => importBackup({ ...data, photos }, mode))
  if (mode === 'replace') {
    const saved = (await loadTripData(tripId))!
    setTripState(tripId, { fileId: remote.id, version: remote.version, md5: remote.md5Checksum, hash: await contentHash(saved) })
  }
}

async function deleteRemoteTrip(token: string, tripId: string, remote: drive.DriveFile, byName: Map<string, drive.DriveFile>) {
  await drive.deleteFile(token, remote.id)
  const photos = [...byName].filter(([name]) => name.startsWith(photoPrefix(tripId)))
  await inParallel(photos, ([, f]) => drive.deleteFile(token, f.id))
  setTripState(tripId, null)
}

/** Runs `task` on every item, `PARALLEL` at a time; results in the items' order. Stops at the first error. */
async function inParallel<T, R>(items: T[], task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  let failed = false
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++
      try {
        results[i] = await task(items[i])
      } catch (err) {
        failed = true
        throw err
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker))
  return results
}

type Keys = Partial<Record<ApiKeyName, string>>

/**
 * The API keys (NAVITIME, Google Maps). A key typed here since the last sync
 * is sent; otherwise the one in Drive is used. An empty key is never sent (an
 * emptied browser storage must not erase the saved key): Drive's fills it in.
 */
async function syncSettings(token: string, remote: drive.DriveFile | undefined): Promise<void> {
  const last = saved.settings
  const lastKeys: Keys = last?.keys ?? (last?.key ? { rapidApiKey: last.key } : {})
  let remoteKeys: Keys = {}
  if (remote) {
    const unchanged =
      last?.fileId === remote.id &&
      (last.version === remote.version || (!!last.md5 && last.md5 === remote.md5Checksum))
    if (unchanged) remoteKeys = lastKeys
    else {
      try {
        const json = JSON.parse(await drive.downloadText(token, remote.id))
        for (const name of API_KEY_NAMES) if (typeof json[name] === 'string' && json[name]) remoteKeys[name] = json[name]
      } catch (err) {
        if (err instanceof drive.AuthError) throw err
      }
    }
  }
  const merged: Keys = {}
  let typedHere = false
  for (const name of API_KEY_NAMES) {
    const local = storedApiKey(name) ?? ''
    const typed = !!local && local !== (lastKeys[name] ?? '') && local !== (remoteKeys[name] ?? '')
    if (typed) typedHere = true
    const value = typed ? local : remoteKeys[name] || local
    if (value) merged[name] = value
    if (value && value !== local) setApiKey(name, value)
  }
  if (typedHere) {
    const file = await drive.uploadFile(token, {
      fileId: remote?.id,
      name: SETTINGS_FILE,
      content: new Blob([JSON.stringify(merged)], { type: 'application/json' }),
    })
    save({ settings: { fileId: file.id, version: file.version, md5: file.md5Checksum, keys: merged } })
  } else if (remote) {
    save({ settings: { fileId: remote.id, version: remote.version, md5: remote.md5Checksum, keys: remoteKeys } })
  }
}

function setTripState(tripId: string, state: TripSyncState | null) {
  const trips = { ...saved.trips }
  if (state) trips[tripId] = state
  else delete trips[tripId]
  save({ trips })
}

async function withRemoteWrites<T>(write: () => Promise<T>): Promise<T> {
  applyingRemote = true
  try {
    return await write()
  } finally {
    applyingRemote = false
  }
}

/** Fingerprint of a trip's content (photos by id: their images never change). */
async function contentHash(data: TripData, photoRefs?: PhotoRef[]): Promise<string> {
  const photos = photoRefs ?? data.photos.map(({ image: _image, ...ref }) => ref)
  const { trip, days, places, legs, expenses, stays, options } = data
  const text = JSON.stringify({ trip, days, places, legs, expenses, stays, options, photos })
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

// --- Automatic sync --------------------------------------------------------------

/** Syncs on start, after changes, when the connection comes back and when the app is put away. */
export function startAutoSync(): void {
  onTripDataChange(() => {
    if (applyingRemote) return
    changeSeq++
    if (!saved.account) return
    if (!saved.pending) {
      save({ pending: true })
      setStatus({ pending: true })
    }
    clearTimeout(debounce)
    debounce = setTimeout(() => void syncNow(), DEBOUNCE_MS)
  })
  window.addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && saved.pending) void syncNow()
    if (document.visibilityState === 'visible') void syncNow()
  })
  // Changes made on another device show up while the app stays open. Only with
  // a valid sign-in: a timer never asks to sign in again.
  setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine && !running && currentToken()) void syncNow()
  }, POLL_MS)
  if (navigator.onLine) void syncNow()
}
