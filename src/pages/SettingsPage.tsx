import { DebugSettings } from '../components/debug/DebugSettings'
import { Icon } from '../components/Icon'
import { DEBUG_AVAILABLE } from '../debug'
import { SyncCard } from '../components/SyncCard'
import { installApp, useInstallState } from '../install'
import { SettingsPanel } from '../SettingsPanel'
import { href, settingsBackHref } from '../router'
import { setTheme, useTheme, type ThemeChoice } from '../theme'
import { t } from '../i18n/t'

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Same as device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function SettingsPage() {
  const theme = useTheme()
  return (
    <>
      <div className="page-title row">
        <a className="icon-button" href={settingsBackHref()} aria-label={t('Back')} title={t('Back')}>
          <Icon name="back" size={20} />
        </a>
        <h1>{t('Settings')}</h1>
      </div>
      <SyncCard />
      <section className="card">
        <h2>{t('Appearance')}</h2>
        <div className="segmented" role="radiogroup" aria-label={t('Theme')}>
          {THEMES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={theme === option.value}
              className={theme === option.value ? 'active' : ''}
              onClick={() => setTheme(option.value)}
            >
              {t(option.label)}
            </button>
          ))}
        </div>
      </section>
      <InstallCard />
      <SettingsPanel />
      {DEBUG_AVAILABLE && (
        <>
          <section className="card">
            <h2>{t('Developer')}</h2>
            <p>
              <a href={href({ page: 'transit-spike' })}>Transit spike (Google vs NAVITIME)</a>
            </p>
            <p>
              <a href={href({ page: 'icons' })}>Icons</a>
            </p>
          </section>
          <DebugSettings />
        </>
      )}
      <p className="muted small app-version">v. {__APP__.version}</p>
    </>
  )
}

function InstallCard() {
  const state = useInstallState()
  const offlineReady = 'serviceWorker' in navigator && navigator.serviceWorker.controller != null
  return (
    <section className="card">
      <h2>{t('Install the app')}</h2>
      {state === 'installed' && <p className="muted small">{t('Tabi is installed on this device.')}</p>}
      {state === 'ready' && (
        <>
          <p className="muted small">{t('Opens in its own window, with its icon among your apps, and works without internet.')}</p>
          <div className="row">
            <button type="button" className="primary" onClick={() => void installApp()}>
              {t('Install Tabi')}
            </button>
          </div>
        </>
      )}
      {state === 'unavailable' && (
        <>
          <p className="muted small">{t("Chrome hasn't offered to install the app here. Things to check on the phone:")}</p>
          <ul className="small install-tips">
            <li>{t('Open the site in the Chrome app itself: not in a link preview inside another app, and not in an incognito tab.')}</li>
            <li>{t('Chrome menu (⋮) → Install app (or Add to home screen → Install).')}</li>
            <li>{t('If only "Create shortcut" shows up: remove the old Tabi shortcut from the home screen, close the tab, open the site again and wait a few seconds before opening the menu.')}</li>
          </ul>
        </>
      )}
      <p className="muted small">
        {offlineReady ? (
          <>
            <Icon name="check" size={14} /> {t('Saved for offline use on this device.')}
          </>
        ) : (
          t('Not saved for offline use yet: reload the page once.')
        )}
      </p>
    </section>
  )
}
