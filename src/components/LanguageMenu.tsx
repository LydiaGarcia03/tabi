import { useRef, useState } from 'react'
import { LANGUAGE, LANGUAGES, setLanguage } from '../i18n/language'
import { t } from '../i18n/t'
import { useDismiss } from '../useDismiss'
import { Icon } from './Icon'

const CODE: Record<string, string> = { en: 'EN', 'pt-BR': 'PT', es: 'ES' }

/**
 * The app's language, in the top bar beside Settings (User, 2026-12-16): a globe opens our own list with each
 * language in its own name; picking one reloads the page in it.
 */
export function LanguageMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useDismiss(ref, open, setOpen)

  return (
    <span className="language-menu" ref={ref}>
      <button
        type="button"
        className="icon-button language-menu-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('Language')}: ${CODE[LANGUAGE]}`}
        title={t('Language')}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
      >
        <Icon name="globe" size={20} />
      </button>
      {open && (
        <ul className="language-menu-list" role="listbox" aria-label={t('Language')}>
          {LANGUAGES.map((l) => (
            <li key={l.value} role="option" aria-selected={l.value === LANGUAGE}>
              <button type="button" lang={l.value} onClick={() => (l.value === LANGUAGE ? setOpen(false) : setLanguage(l.value))}>
                <span>{l.label}</span>
                {l.value === LANGUAGE && <Icon name="check" size={16} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
