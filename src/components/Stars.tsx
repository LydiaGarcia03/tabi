import { Icon } from './Icon'
import { t } from '../i18n/t'

/** 1–5 rating; tapping the current value clears it. Read-only without `onChange`. */
export function Stars({ value, onChange }: { value?: number; onChange?: (value: number | undefined) => void }) {
  if (!onChange) {
    return (
      <span className="stars" aria-label={value ? t('{n} of 5', { n: value }) : t('Not rated')}>
        {value ? (
          [1, 2, 3, 4, 5].map((n) => (
            <span key={n} className={n <= value ? 'on' : ''}>
              <Icon name="star" size={15} filled={n <= value} />
            </span>
          ))
        ) : (
          <span className="muted">—</span>
        )}
      </span>
    )
  }
  return (
    <span className="stars editable" role="radiogroup" aria-label={t('Your rating')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={t('{n} of 5', { n })}
          className={value != null && n <= value ? 'on' : ''}
          onClick={() => onChange(value === n ? undefined : n)}
        >
          <Icon name="star" size={18} filled={value != null && n <= value} />
        </button>
      ))}
    </span>
  )
}
