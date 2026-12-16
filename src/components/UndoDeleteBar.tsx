import { UNDO_MS, undoDelete, usePendingDelete } from '../db/pendingDelete'
import { t } from '../i18n/t'

/**
 * "“Lisbon & Porto” deleted · Undo" at the bottom of the screen while a deleted trip can still come back
 * (User's choice M3 from a mock, 2026-12-15), with a thin line in the app red along its top edge running out
 * (in place of M3's ring: User).
 */
export function UndoDeleteBar() {
  const pending = usePendingDelete()
  if (!pending) return null
  return (
    <div className="undo-bar" role="status" key={pending.since}>
      <span className="undo-bar-time" style={{ animationDuration: `${UNDO_MS}ms` }} aria-hidden="true" />
      <span className="undo-bar-text">{t('“{name}” deleted', { name: pending.name })}</span>
      <button type="button" className="undo-bar-button" onClick={undoDelete}>
        {t('Undo')}
      </button>
    </div>
  )
}
