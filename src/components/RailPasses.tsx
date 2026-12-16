import { useState, type FormEvent } from 'react'
import { formatDay } from '../dates'
import type { Day, RailPass, Trip } from '../db/model'
import { updateTrip } from '../db/trips'
import { formatMoney } from '../format'
import { ALL_JR, JR_COMPANIES, type PassReport } from '../planning/railPasses'
import { CurrencyPicker } from './options/ChoosePanel'
import { Icon } from './Icon'
import { t, tn } from '../i18n/t'
import { InfoTip } from './InfoTip'
import { Sheet } from './Sheet'

/**
 * "Rail passes" on the Budget page, for trips to Japan (User's choice 3-B from a mock, 2026-10-31): one card per pass
 * with what it covers of the days' fares (per person) and whether it pays off; "Use this pass" puts it in what is paid
 * before the trip and takes the fares it covers out of the days (struck through in the legs).
 */
export function RailPassesCard({
  trip,
  days,
  reports,
  companies,
  icCard,
}: {
  trip: Trip
  days: Day[]
  reports: PassReport[]
  companies: string[]
  /** Yen per person to load on an IC card (`icCardFares`). */
  icCard: number
}) {
  const [editing, setEditing] = useState<RailPass | 'new' | null>(null)
  const passes = trip.railPasses ?? []
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const save = (next: RailPass[]) => updateTrip(trip.id, { railPasses: next })
  const change = (id: string, changes: Partial<RailPass>) => save(passes.map((p) => (p.id === id ? { ...p, ...changes } : p)))

  return (
    <section className="card rail-passes">
      <div className="money-head">
        <p className="trip-money-kicker">
          <Icon name="ticket" size={16} /> {t('Rail passes')}
        </p>
        <button type="button" className="link small" onClick={() => setEditing('new')}>
          <Icon name="plus" size={14} /> {t('Add')}
        </button>
      </div>
      {reports.length === 0 && (
        <p className="muted small">{t("Add a pass (JR Pass, Kansai Area Pass…) with its price: it's compared with the fares of your days' routes.")}</p>
      )}
      {reports.map((report) => {
        const { pass } = report
        return (
          <div key={pass.id} className={`rail-pass${pass.use ? ' in-use' : ''}`}>
            <div className="rail-pass-head">
              <strong>{pass.name}</strong>
              <Verdict report={report} />
              <button type="button" className="ghost icon-button" aria-label={t('Edit {name}', { name: pass.name })} title={t('Edit')} onClick={() => setEditing(pass)}>
                <Icon name="edit" size={16} />
              </button>
            </div>
            <p className="muted small">
              {tn(pass.days, '{n} day', '{n} days')} · {pass.validOn.join(', ') || t('no company chosen')}
              {pass.shinkansen && ` · ${t('shinkansen')}`}
              {pass.price && ` · ${t('{amount} per person', { amount: formatMoney(pass.price) })}`}
            </p>
            <p className="small">
              {t('Covers')} <strong>{formatMoney(report.covered)}</strong> {t('of fares')}{' '}
              <span className="muted">({tn(report.rides, '{n} ride', '{n} rides')})</span> {t('on')}{' '}
              <select
                className="compact small"
                aria-label={t('Days it is used')}
                value={pass.startDate ?? ''}
                onChange={(e) => change(pass.id, { startDate: e.target.value || undefined })}
              >
                <option value="">
                  {dayRange(report.bestFirstDay, pass.days, sorted.length)} {t('(most covered)')}
                </option>
                {sorted.slice(0, Math.max(1, sorted.length - pass.days + 1)).map((d, i) => (
                  <option key={d.id} value={d.date}>
                    {dayRange(i + 1, pass.days, sorted.length)} · {t('from {date}', { date: formatDay(d.date) })}
                  </option>
                ))}
              </select>
            </p>
            <div className="rail-pass-use">
              <label className="check">
                <input type="checkbox" role="switch" className="toggle" checked={!!pass.use} onChange={(e) => change(pass.id, { use: e.target.checked })} />
                {t('Use this pass')}
              </label>
              {pass.use && (
                <label className="check small">
                  <input type="checkbox" checked={!!pass.booked} onChange={(e) => change(pass.id, { booked: e.target.checked })} />
                  {t('Booked')}
                </label>
              )}
            </div>
          </div>
        )
      })}
      {icCard > 0 && (
        <p className="ic-card small">
          <Icon name="wallet" size={16} />
          <span>
            {t('Load on your IC card:')} <strong>≈ {formatMoney({ amount: icCard, currency: 'JPY' })}</strong>{' '}
            <span className="muted">{t('per person')}</span>
          </span>
          <InfoTip label={t('About the IC card')} align="end">
            {/* One point per line, the name in bold (User: a run-on text was hard to read). */}
            <span className="tip-lines">
              <span>
                <strong>{t("What's in this amount:")}</strong> {t("your days' trains, subways and buses that no pass in use covers.")}
              </span>
              <span>
                <strong>{t('Not in it:')}</strong> {t('the shinkansen, taxis and flights, usually paid apart.')}
              </span>
              <span>
                <strong>{t('Which card:')}</strong>{' '}
                {t('any IC card (Suica, ICOCA, PASMO…) works in every big city of Japan, with the same balance.')}
              </span>
              <span>
                <strong>{t('Good to know:')}</strong>{' '}
                {t("one ride can't start in one region and end in another, and some rural lines and buses don't take IC cards.")}
              </span>
            </span>
          </InfoTip>
        </p>
      )}
      {editing && (
        <PassSheet
          trip={trip}
          pass={editing === 'new' ? undefined : editing}
          companies={companies}
          onClose={() => setEditing(null)}
          onSave={(pass) => {
            void save(passes.some((p) => p.id === pass.id) ? passes.map((p) => (p.id === pass.id ? pass : p)) : [...passes, pass])
            setEditing(null)
          }}
          onDelete={(id) => {
            void save(passes.filter((p) => p.id !== id))
            setEditing(null)
          }}
        />
      )}
    </section>
  )
}

/** "Days 3–5" (or "Day 3"). */
function dayRange(first: number, length: number, count: number): string {
  const last = Math.min(count, first + length - 1)
  return last > first ? t('Days {first}–{last}', { first, last }) : t('Day {n}', { n: first })
}

function Verdict({ report }: { report: PassReport }) {
  if (report.saves == null) return <span className="tag">{t('Add its price')}</span>
  const currency = report.covered.currency
  return report.saves >= 0 ? (
    <span className="tag ok-tag">{t('Saves {amount}', { amount: formatMoney({ amount: report.saves, currency }) })}</span>
  ) : (
    <span className="tag alert-tag">{t('Costs {amount} more', { amount: formatMoney({ amount: -report.saves, currency }) })}</span>
  )
}

const JR_CHOICES = [ALL_JR, ...Object.keys(JR_COMPANIES)]

/** Adding or changing a pass: name, days, price per person, the companies it is valid on, the shinkansen. */
function PassSheet({
  trip,
  pass,
  companies,
  onClose,
  onSave,
  onDelete,
}: {
  trip: Trip
  pass?: RailPass
  companies: string[]
  onClose: () => void
  onSave: (pass: RailPass) => void
  onDelete: (id: string) => void
}) {
  const [name, setName] = useState(pass?.name ?? '')
  const [days, setDays] = useState(String(pass?.days ?? 7))
  const [price, setPrice] = useState(pass?.price ? String(pass.price.amount) : '')
  const [currency, setCurrency] = useState(pass?.price?.currency ?? 'JPY')
  const [validOn, setValidOn] = useState<string[]>(pass?.validOn ?? [ALL_JR])
  const [shinkansen, setShinkansen] = useState(pass?.shinkansen ?? false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const dayCount = Number(days)
  const valid = name.trim() !== '' && Number.isInteger(dayCount) && dayCount >= 1 && validOn.length > 0
  const toggle = (company: string) => setValidOn(validOn.includes(company) ? validOn.filter((c) => c !== company) : [...validOn, company])

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    const amount = Number(price)
    onSave({
      ...pass,
      id: pass?.id ?? crypto.randomUUID(),
      name: name.trim(),
      days: dayCount,
      price: price.trim() !== '' && Number.isFinite(amount) && amount >= 0 ? { amount, currency } : undefined,
      validOn,
      shinkansen: shinkansen || undefined,
    })
  }

  return (
    <Sheet title={pass ? pass.name : t('New rail pass')} onClose={onClose}>
      <form className="pass-sheet" onSubmit={submit}>
        <label>
          {t('Name')}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Type the pass’s name')} autoFocus={!pass} />
        </label>
        <div className="field-row">
          <label>
            {t('Days')}
            <input type="number" min="1" step="1" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
          <div>
            <span className="field-label">{t('Price per person')}</span>
            <div className="add-trip-price">
              <input type="number" min="0" step="any" inputMode="decimal" aria-label={t('Price per person')} value={price} onChange={(e) => setPrice(e.target.value)} />
              <CurrencyPicker trip={trip} value={currency} onChange={setCurrency} />
            </div>
          </div>
        </div>
        <div>
          <span className="field-label">{t('Valid on')}</span>
          <div className="chip-picker">
            {[...JR_CHOICES, ...companies].map((company) => (
              <button
                key={company}
                type="button"
                className={validOn.includes(company) ? 'active' : undefined}
                aria-pressed={validOn.includes(company)}
                onClick={() => toggle(company)}
              >
                {company}
              </button>
            ))}
          </div>
          <p className="muted small">
            {t("The companies of your routes are listed after the JR ones. Exceptions (like the Nozomi on the JR Pass) aren't checked: keep them in mind.")}
          </p>
        </div>
        <label className="check">
          <input type="checkbox" checked={shinkansen} onChange={(e) => setShinkansen(e.target.checked)} />
          {t('Covers the shinkansen')}
        </label>
        <div className="row sheet-actions">
          <button type="submit" className="primary" disabled={!valid}>
            {t('Save')}
          </button>
          <button type="button" onClick={onClose}>
            {t('Cancel')}
          </button>
          {pass &&
            (confirmDelete ? (
              <button type="button" className="danger" onClick={() => onDelete(pass.id)}>
                {t('Delete the pass')}
              </button>
            ) : (
              <button type="button" className="danger-outline" onClick={() => setConfirmDelete(true)}>
                {t('Delete…')}
              </button>
            ))}
        </div>
      </form>
    </Sheet>
  )
}
