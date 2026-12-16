import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { airportText, countryName, flagEmoji, loadAirports, searchAirports, type WorldAirport } from '../places/airports'
import { useDismiss } from '../useDismiss'
import { t } from '../i18n/t'

/**
 * A flight's From / To (User, 2026-12-16): typed freely, and while typing our own list of the airports matching
 * ("naveg" → 🇧🇷 Navegantes (NVT), the airport's name and country under it). Picking one writes "Navegantes (NVT)".
 * Keyboard: ↑ ↓ to move, Enter to pick, Esc to close (only the list, not the sheet around it).
 */
export function AirportInput({
  value,
  onChange,
  placeholder,
  'aria-label': ariaLabel,
}: {
  value: string
  onChange: (text: string) => void
  placeholder?: string
  'aria-label'?: string
}) {
  const [airports, setAirports] = useState<WorldAirport[] | null>(null)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLSpanElement>(null)

  useDismiss(root, expanded, setExpanded)

  // Loaded the first time the field is focused.
  const [wanted, setWanted] = useState(false)
  useEffect(() => {
    if (!wanted || airports) return
    let live = true
    void loadAirports().then((list) => live && setAirports(list))
    return () => {
      live = false
    }
  }, [wanted, airports])

  const shown = airports && expanded ? searchAirports(airports, query) : []

  const pick = (a: WorldAirport) => {
    onChange(airportText(a))
    setExpanded(false)
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && expanded && shown.length) {
      e.preventDefault()
      e.stopPropagation()
      setExpanded(false)
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown.length) {
      e.preventDefault()
      setActive((i) => Math.min(shown.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))))
    } else if (e.key === 'Enter' && shown[active]) {
      e.preventDefault()
      pick(shown[active])
    }
  }

  return (
    <span ref={root} className="airport-input">
      <input
        value={value}
        autoComplete="off"
        placeholder={placeholder}
        aria-label={ariaLabel}
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-autocomplete="list"
        onFocus={() => setWanted(true)}
        onChange={(e) => {
          onChange(e.target.value)
          setQuery(e.target.value)
          setActive(0)
          setExpanded(true)
        }}
        onKeyDown={onKeyDown}
      />
      {shown.length > 0 && (
        <ul className="option-select-list airport-list" role="listbox" aria-label={t('Airports')}>
          {shown.map((a, i) => (
            <li
              key={a.code}
              role="option"
              aria-selected={airportText(a) === value}
              className={`option-select-item${i === active ? ' active' : ''}`}
              onPointerEnter={() => setActive(i)}
              // Keeps the focus in the field.
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.preventDefault()
                pick(a)
              }}
            >
              <span className="airport-flag" aria-hidden="true">
                {flagEmoji(a.country)}
              </span>
              <span className="option-select-text">
                <span className="option-select-name">
                  {a.city} <span className="airport-code">({a.code})</span>
                </span>
                <span className="muted small option-select-name">
                  {a.name} · {countryName(a.country)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
