import { useState } from 'react'
import { getApiKey, setApiKey, storedApiKey } from './settings'
import { syncNow } from './sync/sync'
import { t } from './i18n/t'

/**
 * The user's own API keys. None is in the published build (the site is public,
 * so a key in it could be used by anyone who opens it).
 */
export function SettingsPanel() {
  const [google, setGoogle] = useState(() => storedApiKey('googleMapsKey') ?? '')
  const [rapid, setRapid] = useState(() => storedApiKey('rapidApiKey') ?? '')
  const [saved, setSaved] = useState(false)

  return (
    <section className="card">
      <h2>{t('Your API keys')}</h2>
      <p className="muted small">
        {t('Stored on this device, and in your Google Drive when you are signed in (Account & sync), so your other devices get them too. Never sent anywhere else except Google and RapidAPI.')}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const before = getApiKey('googleMapsKey')
          setApiKey('googleMapsKey', google.trim())
          setApiKey('rapidApiKey', rapid.trim())
          setSaved(true)
          void syncNow()
          // Google's map script loads once per page: another key needs a reload.
          if (before && before !== getApiKey('googleMapsKey')) location.reload()
        }}
      >
        <label>
          {t('Google Maps API key')}
          <input
            type="password"
            autoComplete="off"
            value={google}
            onChange={(e) => {
              setGoogle(e.target.value)
              setSaved(false)
            }}
          />
        </label>
        <p className="muted small">
          {t('For the map, place search, walking and car routes. Create it in Google Cloud with Maps JavaScript API, Places API (New) and Routes API, restricted to')} <code>{location.origin}/*</code>.
        </p>
        <label>
          {t('RapidAPI key (NAVITIME)')}
          <input
            type="password"
            autoComplete="off"
            value={rapid}
            onChange={(e) => {
              setRapid(e.target.value)
              setSaved(false)
            }}
          />
        </label>
        <p className="muted small">{t('For public transport routes in Japan.')}</p>
        <button type="submit">{t('Save')}</button> {saved && <span className="muted small">{t('Saved.')}</span>}
      </form>
    </section>
  )
}
