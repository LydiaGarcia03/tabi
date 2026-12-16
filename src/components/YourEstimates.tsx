import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { isSkipped, itemAmount } from '../budget'
import { WIDE } from '../breakpoints'
import type { Estimate, Trip } from '../db/model'
import { changeEstimate, deleteEstimate } from '../db/estimates'
import { scheduleDelete } from '../db/pendingDelete'
import { formatMoney, formatMoneyShort } from '../format'
import type { Money } from '../routing/types'
import { useMediaQuery } from '../useMediaQuery'
import { Icon } from './Icon'
import { MoneyField } from './MoneyField'
import { t } from '../i18n/t'

/**
 * "Your estimates" in an open category of the Budget page (User's choice V1 from a mock, 2026-12-16): only the
 * estimates typed by hand ("Action figures", "Suica"…) have a circle, just before the name. The circle asks what it
 * really cost — in the row itself, in place of the amount, so nothing moves (User) — with the estimate written in it
 * (0 = skipped: didn't buy it). A tap on the name edits it. Rows as tight as the estimate table above (same font,
 * same padding). Phones: the estimate under the name, the spent amount on the right; computers: a table with
 * Estimate and Spent side by side (User: not one above the other), pencil and trash on hover. Deleting shows "Undo".
 */
export function YourEstimates({
  trip,
  estimates,
  spent,
  done,
}: {
  trip: Trip
  estimates: Estimate[]
  /** What the ones marked spent cost, in "my money". */
  spent: number
  /** How many are marked (spent or skipped). */
  done: number
}) {
  const wide = useMediaQuery(WIDE)
  const [open, setOpen] = useState<{ id: string; kind: 'spend' | 'edit' } | null>(null)
  const show = (amount: number) => formatMoney({ amount, currency: trip.displayCurrency })
  const shown = (money: Money) => {
    const value = itemAmount({ amount: money }, trip)
    return value != null ? show(value) : formatMoney(money)
  }
  const close = () => setOpen(null)
  // A tap on an empty circle asks what it cost; on a ticked one (spent or skipped) clears it back to "not yet"
  // (User, 2026-12-16). The amount can still be changed with the pencil.
  const spendOn = (e: Estimate) => {
    if (e.spent) {
      close()
      void changeEstimate(trip.id, e.id, { spent: undefined })
    } else setOpen(open?.id === e.id && open.kind === 'spend' ? null : { id: e.id, kind: 'spend' })
  }
  const editOn = (e: Estimate) => setOpen({ id: e.id, kind: 'edit' })
  const remove = async (e: Estimate) => {
    close()
    const restore = await deleteEstimate(trip.id, e.id)
    scheduleDelete({ name: e.label, restore })
  }
  const title = (
    <>
      {t('Added by you')}
      {done > 0 && (
        <span className="your-estimates-sum">
          {t('{amount} spent · {n} of {m}', { amount: show(spent), n: done, m: estimates.length })}
        </span>
      )}
    </>
  )
  const name = (e: Estimate, sub?: ReactNode) => (
    <span className="your-estimate-name-cell">
      <SpentCircle estimate={e} onClick={() => spendOn(e)} />
      <button type="button" className="your-estimate-name" onClick={() => editOn(e)} title={t('Edit')}>
        <span>{e.label}</span>
        {sub}
      </button>
    </span>
  )

  if (wide) {
    return (
      <>
        <table className="estimate-table your-estimates-table">
          <thead>
            <tr>
              <th>{title}</th>
              <th className="num">{t('Estimate')}</th>
              <th className="num">{t('Spent')}</th>
              <th aria-label={t('Actions')} />
            </tr>
          </thead>
          <tbody>
            {estimates.map((e) => {
              const mode = open?.id === e.id ? open.kind : null
              if (mode === 'edit') return <EditRow key={e.id} trip={trip} estimate={e} onClose={close} />
              return (
                <tr key={e.id} className={[mode && 'active', isSkipped(e) && 'skipped'].filter(Boolean).join(' ') || undefined}>
                  <td>{name(e)}</td>
                  <td className={`num${e.spent ? ' muted' : ''}${isSkipped(e) ? ' strike' : ''}`}>{shown(e.amount)}</td>
                  <td className="num">
                    {mode === 'spend' ? (
                      <SpendInput trip={trip} estimate={e} onClose={close} />
                    ) : isSkipped(e) ? (
                      <span className="muted">{t('Skipped')}</span>
                    ) : e.spent ? (
                      <>
                        <Difference trip={trip} estimate={e} /> <strong>{shown(e.spent)}</strong>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="your-estimate-actions">
                    {mode === 'spend' ? (
                      <SaveCancel form={`spend-${e.id}`} onClose={close} />
                    ) : (
                      <>
                        <button type="button" className="ghost icon-button" aria-label={t('Edit {name}', { name: e.label })} title={t('Edit')} onClick={() => editOn(e)}>
                          <Icon name="edit" size={15} />
                        </button>
                        <button type="button" className="ghost icon-button danger-hover" aria-label={t('Delete {name}', { name: e.label })} title={t('Delete')} onClick={() => void remove(e)}>
                          <Icon name="trash" size={15} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="muted small your-estimates-hint">{t('Check the circle to inform what you really paid. You can inform 0 if the item was skipped.')}</p>
      </>
    )
  }

  return (
    <div className="your-estimates">
      <p className="your-estimates-title">{title}</p>
      <ul className="your-estimates-list">
        {estimates.map((e) => {
          const mode = open?.id === e.id ? open.kind : null
          return (
            <li key={e.id} className={isSkipped(e) ? 'skipped' : undefined}>
              {mode === 'edit' ? (
                <EditForm trip={trip} estimate={e} onClose={close} onDelete={() => void remove(e)} />
              ) : (
                <div className={`your-estimate-row${mode ? ' active' : ''}`}>
                  {name(
                    e,
                    e.spent && (
                      <span className="muted small">
                        {isSkipped(e) ? `${t('skipped')} · ` : ''}
                        {t('estimate {amount}', { amount: shown(e.amount) })}
                      </span>
                    ),
                  )}
                  {mode === 'spend' ? (
                    <span className="your-estimate-spend">
                      <SpendInput trip={trip} estimate={e} onClose={close} />
                      <SaveCancel form={`spend-${e.id}`} onClose={close} />
                    </span>
                  ) : (
                    <span className="num your-estimate-amount">
                      {e.spent && !isSkipped(e) ? (
                        <>
                          <strong>{shown(e.spent)}</strong>
                          <Difference trip={trip} estimate={e} />
                        </>
                      ) : (
                        <span className="muted">{isSkipped(e) ? show(0) : shown(e.amount)}</span>
                      )}
                    </span>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="muted small your-estimates-hint">{t('Check the circle to inform what you really paid. You can inform 0 if the item was skipped.')}</p>
    </div>
  )
}

/** Empty = not yet; green ✓ = spent; gray − = skipped. */
function SpentCircle({ estimate, onClick }: { estimate: Estimate; onClick: () => void }) {
  const state = isSkipped(estimate) ? 'skipped' : estimate.spent ? 'spent' : ''
  return (
    <button
      type="button"
      className={`spent-circle ${state}`}
      onClick={onClick}
      aria-label={t('What did {name} cost?', { name: estimate.label })}
      title={
        state === 'spent' ? t('Spent · tap to clear') : state === 'skipped' ? t('Skipped · tap to clear') : t('What did it cost? (0 = skipped)')
      }
    >
      {state === 'spent' && <Icon name="check" size={11} weight={3} />}
      {state === 'skipped' && <Icon name="minus" size={11} weight={3} />}
    </button>
  )
}

/** "+R$60" (over the estimate) or "−R$40", when both convert to "my money". */
function Difference({ trip, estimate }: { trip: Trip; estimate: Estimate }) {
  const spent = estimate.spent && itemAmount({ amount: estimate.spent }, trip)
  const planned = itemAmount(estimate, trip)
  if (spent == null || planned == null || spent === planned || !estimate.spent) return null
  const diff = spent - planned
  return (
    <span className={`estimate-diff ${diff > 0 ? 'over' : 'under'}`}>
      {diff > 0 ? '+' : '−'}
      {formatMoneyShort({ amount: Math.abs(diff), currency: trip.displayCurrency })}
    </span>
  )
}

const amountText = (money?: Money) => (money ? String(money.amount) : '')

const parse = (text: string): number | null => {
  const n = Number(text.replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null
}

// Esc closes the row's field, not a sheet or page around it.
const escapeTo = (close: () => void) => (e: KeyboardEvent) => {
  if (e.key !== 'Escape') return
  e.preventDefault()
  e.stopPropagation()
  close()
}

/** ✓ and ✕ of a row being changed (the form is the row's own, by id). */
export function SaveCancel({ form, onClose, disabled }: { form: string; onClose: () => void; disabled?: boolean }) {
  return (
    <span className="your-estimate-buttons">
      <button type="submit" form={form} className="primary icon-button" disabled={disabled} aria-label={t('Save')} title={t('Save')}>
        <Icon name="check" size={14} />
      </button>
      <button type="button" className="ghost icon-button" aria-label={t('Cancel')} title={t('Cancel (Esc)')} onClick={onClose}>
        <Icon name="close" size={14} />
      </button>
    </span>
  )
}

/** The circle's field, where the amount was: the estimate written in it and selected; Enter or ✓ saves. */
function SpendInput({ trip, estimate, onClose }: { trip: Trip; estimate: Estimate; onClose: () => void }) {
  const [text, setText] = useState(amountText(estimate.spent ?? estimate.amount))
  const [currency, setCurrency] = useState((estimate.spent ?? estimate.amount).currency)

  function submit(e: FormEvent) {
    e.preventDefault()
    const value = parse(text)
    if (value == null) return
    void changeEstimate(trip.id, estimate.id, { spent: { amount: value, currency } }).then(onClose)
  }

  return (
    <form id={`spend-${estimate.id}`} className="money-form" onSubmit={submit} onKeyDown={escapeTo(onClose)}>
      <MoneyField
        trip={trip}
        value={text}
        onChange={setText}
        currency={currency}
        onCurrency={setCurrency}
        label={t('What {name} cost (0 = skipped)', { name: estimate.label })}
        autoFocus
      />
    </form>
  )
}

function useEditDraft(trip: Trip, estimate: Estimate, onClose: () => void) {
  const [label, setLabel] = useState(estimate.label)
  const [amount, setAmount] = useState(amountText(estimate.amount))
  const [spent, setSpent] = useState(amountText(estimate.spent))
  const [currency, setCurrency] = useState(estimate.amount.currency)
  const [spentCurrency, setSpentCurrency] = useState(estimate.spent?.currency ?? estimate.amount.currency)
  const planned = parse(amount)
  const real = spent.trim() === '' ? undefined : parse(spent)
  const valid = planned != null && real !== null
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    void changeEstimate(trip.id, estimate.id, {
      label: label.trim() || estimate.label,
      amount: { amount: planned!, currency },
      spent: real == null ? undefined : { amount: real, currency: spentCurrency },
    }).then(onClose)
  }
  return {
    valid,
    submit,
    name: <input className="row-input" aria-label={t('Name')} value={label} autoFocus onChange={(e) => setLabel(e.target.value)} />,
    estimate: <MoneyField trip={trip} value={amount} onChange={setAmount} currency={currency} onCurrency={setCurrency} label={t('Estimate')} />,
    spent: (
      <MoneyField
        trip={trip}
        value={spent}
        onChange={setSpent}
        currency={spentCurrency}
        onCurrency={setSpentCurrency}
        label={t('Spent')}
        placeholder={t('―')}
      />
    ),
  }
}

/** Computers: the row itself becomes the fields, same height. */
function EditRow({ trip, estimate, onClose }: { trip: Trip; estimate: Estimate; onClose: () => void }) {
  const draft = useEditDraft(trip, estimate, onClose)
  const form = `edit-${estimate.id}`
  return (
    <tr className="active" onKeyDown={escapeTo(onClose)}>
      <td>
        <form id={form} onSubmit={draft.submit} className="your-estimate-name-cell">
          <SpentCircle estimate={estimate} onClick={() => {}} />
          {draft.name}
        </form>
      </td>
      <td className="num">{draft.estimate}</td>
      <td className="num">{draft.spent}</td>
      <td className="your-estimate-actions">
        <SaveCancel form={form} onClose={onClose} disabled={!draft.valid} />
      </td>
    </tr>
  )
}

/** Phones: name, estimate and spent under each other in the row's place; Delete, Cancel, Save. */
function EditForm({ trip, estimate, onClose, onDelete }: { trip: Trip; estimate: Estimate; onClose: () => void; onDelete: () => void }) {
  const draft = useEditDraft(trip, estimate, onClose)
  return (
    <form className="estimate-edit" onSubmit={draft.submit} onKeyDown={escapeTo(onClose)}>
      <label>
        <span>{t('Name')}</span>
        {draft.name}
      </label>
      <label>
        <span>{t('Estimate')}</span>
        {draft.estimate}
      </label>
      <label>
        <span>{t('Spent')}</span>
        {draft.spent}
      </label>
      <div className="estimate-edit-actions">
        <button type="button" className="link danger-text" onClick={onDelete}>
          <Icon name="trash" size={14} /> {t('Delete')}
        </button>
        <span className="muted">{t('Empty = not yet · 0 = skipped')}</span>
        <button type="button" className="link" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button type="submit" className="primary small-button" disabled={!draft.valid}>
          {t('Save')}
        </button>
      </div>
    </form>
  )
}
