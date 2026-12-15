// Device-only settings. Nothing here is ever sent anywhere except the API it
// belongs to (and the user's own Google Drive when sync is on).

import { useSyncExternalStore } from 'react'

/**
 * The user's own API keys, typed in Settings. None is baked into the published
 * build: the site is public, so a key in it could be used by anyone.
 */
export type ApiKeyName = 'rapidApiKey' | 'googleMapsKey'
export const API_KEY_NAMES: ApiKeyName[] = ['rapidApiKey', 'googleMapsKey']

const STORAGE: Record<ApiKeyName, string> = {
  rapidApiKey: 'tabi.rapidApiKey',
  googleMapsKey: 'tabi.googleMapsKey',
}

const keyListeners = new Set<() => void>()

/** The key typed on this device (what Settings shows, sync sends and backups carry). */
export function storedApiKey(name: ApiKeyName): string | null {
  try {
    return localStorage.getItem(STORAGE[name]) || null
  } catch {
    return null
  }
}

/** The key to use: the one typed, else (local development only) the one in .env.local. */
export function getApiKey(name: ApiKeyName): string | null {
  const stored = storedApiKey(name)
  if (stored) return stored
  if (name === 'googleMapsKey' && import.meta.env.DEV) return import.meta.env.VITE_GOOGLE_MAPS_API_KEY || null
  return null
}

export function setApiKey(name: ApiKeyName, key: string): void {
  try {
    if (key) localStorage.setItem(STORAGE[name], key)
    else localStorage.removeItem(STORAGE[name])
  } catch {
    // Storage unavailable (private mode): the key just won't persist.
  }
  keyListeners.forEach((listener) => listener())
}

/** The key, kept up to date (a key arriving from Drive shows the map at once). */
export function useApiKey(name: ApiKeyName): string | null {
  return useSyncExternalStore(
    (listener) => {
      keyListeners.add(listener)
      return () => keyListeners.delete(listener)
    },
    () => getApiKey(name),
  )
}

export const getRapidApiKey = () => getApiKey('rapidApiKey')
export const setRapidApiKey = (key: string) => setApiKey('rapidApiKey', key)

export function loadJson<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : null
  } catch {
    return null
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore: quota exceeded or storage unavailable.
  }
}
