import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { itemAmount } from '../budget'
import type { Trip } from '../db/model'
import { setItinerarySpent } from '../db/estimates'
import { formatMoney, formatMoneyShort } from '../format'
import { Icon } from './Icon'
import { SaveCancel } from './YourEstimates'
import { MoneyField } from './MoneyField'
import { t } from '../i18n/t'

// What an itinerary item really cost, typed on the Budget page (User's choices 1A, 2A, 3A from a mock, 2026-12-16):
// itinerary items have no circle, only a pencil beside them (they can't be deleted here: that's done in the
// itinerary). The pencil turns the Spent cell (on phones the amount) into a field with the estimate written in it and
// selected; ✓ / Enter saves, ✕ / Esc cancels; empty = back to not yet, 0 = skipped. Stored on `Trip.itinerarySpent`
// in "my money". Transport: one per day and kind of transport, each flight its own.

/** The table's state: which row's field is open (one at a time), and the layout. */
export interface SpentControl {
  trip: Trip
  /** Computers: Estimate and Spent side by side; phones: one amount (the real cost once typed, else the estimate). */
  wide: boolean
  editing: string | null
  setEditing: (key: string | null) => void
}

const parse = (text: string): number | null => {
  const n = Number(text.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * A row's money cells. `spentKey` = an item (or a day's fares of one kind) with its pencil; without it, a group row
 * whose `spent` is what its marked items cost (undefined = none marked).
 */
export function SpentCells({
  ctl,
  estimate,
  spentKey,
  spent: groupSpent,
}: {
  ctl: SpentControl
  /** In "my money"; null when it can't be converted. */
  estimate: number | null
  spentKey?: string
  spent?: number
}) {
  const { trip, wide, editing, setEditing } = ctl
  const show = (amount: number) => formatMoney({ amount, currency: trip.displayCurrency })
  const real = spentKey ? trip.itinerarySpent?.[spentKey] : undefined
  const spent = spentKey ? (real ? (itemAmount({ amount: real }, trip) ?? undefined) : undefined) : groupSpent
  const open = !!spentKey && editing === spentKey
  const close = () => setEditing(null)
  const estimateText = estimate != null ? show(estimate) : '—'
  const skipped = !!spentKey && spent === 0

  const field = open && <SpentInput key={spentKey} ctl={ctl} spentKey={spentKey!} initial={spent ?? estimate ?? 0} />
  const diff = spent != null && spent > 0 && estimate != null && spent !== estimate && (
    <span className={`estimate-diff ${spent > estimate ? 'over' : 'under'}`}>
      {spent > estimate ? '+' : '−'}
      {formatMoneyShort({ amount: Math.abs(spent - estimate), currency: trip.displayCurrency })}
    </span>
  )
  const actions = (
    <td className="spent-actions">
      {open ? (
        <SaveCancel form={`itin-spend-${spentKey}`} onClose={close} />
      ) : (
        spentKey && (
          <button
            type="button"
            className="ghost icon-button"
            aria-label={t('What did it really cost?')}
            title={t('What did it really cost? (0 = skipped)')}
            onClick={() => setEditing(spentKey)}
          >
            <Icon name="edit" size={15} />
          </button>
        )
      )}
    </td>
  )

  if (wide) {
    return (
      <>
        <td className={`num${spent != null ? ' muted' : ''}${skipped ? ' strike' : ''}`}>{estimateText}</td>
        <td className="num">
          {field ||
            (skipped ? (
              <span className="muted">{t('Skipped')}</span>
            ) : spent != null ? (
              <>
                {diff} <strong>{show(spent)}</strong>
              </>
            ) : (
              <span className="muted">—</span>
            ))}
        </td>
        {actions}
      </>
    )
  }
  return (
    <>
      <td className="num">
        {field ||
          (skipped ? (
            <span className="muted">{t('Skipped')}</span>
          ) : spent != null && spentKey ? (
            <span className="spent-amount">
              <strong>{show(spent)}</strong>
              {diff}
            </span>
          ) : (
            estimateText
          ))}
      </td>
      {actions}
    </>
  )
}

function SpentInput({ ctl, spentKey, initial }: { ctl: SpentControl; spentKey: string; initial: number }) {
  const { trip, setEditing } = ctl
  const saved = trip.itinerarySpent?.[spentKey]
  // What was typed before, in its currency; else the estimate in "my money".
  const [text, setText] = useState(saved ? String(saved.amount) : String(Math.round(initial * 100) / 100))
  const [currency, setCurrency] = useState(saved?.currency ?? trip.displayCurrency)
  const close = () => setEditing(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    const value = text.trim() === '' ? undefined : parse(text)
    if (value === null) return
    void setItinerarySpent(trip.id, spentKey, value == null ? undefined : { amount: value, currency }).then(close)
  }
  // Esc closes the field, not a sheet or page around it.
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
  }

  return (
    <form id={`itin-spend-${spentKey}`} className="money-form" onSubmit={submit} onKeyDown={escape}>
      <MoneyField
        trip={trip}
        value={text}
        onChange={setText}
        currency={currency}
        onCurrency={setCurrency}
        label={t('What it really cost')}
        autoFocus
      />
    </form>
  )
}
