import type { InsideDraft } from '../places/floors'
import { Icon } from './Icon'
import { t } from '../i18n/t'

/**
 * A place inside a building (User's choice E2 from a mock, 2026-11-01): a short "Floor" field, and once a floor
 * is typed, the building and how to get there. Empty for most places, so it never shows three empty fields.
 */
export function FloorField({ value, onChange }: { value: InsideDraft; onChange: (value: InsideDraft) => void }) {
  return (
    <label className="floor-field">
      {t('Floor')}
      <input
        value={value.floor}
        placeholder="—"
        maxLength={20}
        onChange={(e) => onChange({ ...value, floor: e.target.value })}
      />
    </label>
  )
}

/** The place editor's version: "Floor [ 9 ]" in one small box, beside the address. */
export function FloorPill({ value, onChange }: { value: InsideDraft; onChange: (value: InsideDraft) => void }) {
  return (
    <label className="pill-field floor-pill">
      <span className="pill-unit">{t('Floor')}</span>
      <input value={value.floor} placeholder="—" maxLength={20} onChange={(e) => onChange({ ...value, floor: e.target.value })} />
    </label>
  )
}

/** The place editor's version of the building and the way: two boxes with an icon each, no labels. */
export function InsidePills({ value, onChange }: { value: InsideDraft; onChange: (value: InsideDraft) => void }) {
  if (!value.floor.trim()) return null
  return (
    <div className="inside-pills">
      <label className="pill-field" title={t('Building')}>
        <Icon name="layers" size={15} />
        <input
          value={value.building}
          placeholder={t('Building · e.g. Daimaru, North wing')}
          aria-label={t('Building')}
          onChange={(e) => onChange({ ...value, building: e.target.value })}
        />
      </label>
      <label className="pill-field" title={t('How to get there')}>
        <Icon name="stairs" size={15} />
        <input
          value={value.way}
          placeholder={t('How to get there · e.g. lifts behind the cosmetics hall')}
          aria-label={t('How to get there')}
          onChange={(e) => onChange({ ...value, way: e.target.value })}
        />
      </label>
    </div>
  )
}

/** The building and the way to the floor: only once a floor is typed. */
export function InsideMore({ value, onChange }: { value: InsideDraft; onChange: (value: InsideDraft) => void }) {
  if (!value.floor.trim()) return null
  return (
    <div className="field-row inside-fields">
      <label>
        {t('Building')}
        <input value={value.building} placeholder={t('Store or wing, if it helps')} onChange={(e) => onChange({ ...value, building: e.target.value })} />
      </label>
      <label>
        {t('How to get there')}
        <input value={value.way} placeholder={t('Lifts, stairs, entrance…')} onChange={(e) => onChange({ ...value, way: e.target.value })} />
      </label>
    </div>
  )
}
