import { useState, type FormEvent } from 'react'
import type { Segment } from '../db/model'
import { MODE_LABEL } from '../format'
import type { SegmentMode } from '../routing/types'
import { LineColorPicker } from './LineColorPicker'
import { t } from '../i18n/t'

const MODES = Object.keys(MODE_LABEL) as SegmentMode[]

interface Props {
  segment?: Segment
  /** Trip currency, used for a new cost. */
  currency: string
  /** The trip's currencies (a choice next to the cost when there are several). */
  currencies?: string[]
  /** Prefilled stop names for a new segment. */
  defaults?: { fromName?: string; toName?: string }
  onSave: (segment: Segment) => void
  /** Saves, then starts drawing the segment on the map. Hidden when not given. */
  onSaveAndDraw?: (segment: Segment) => void
  onCancel: () => void
}

/** Manual entry or editing of one segment. Unknown fields (path, times) are kept. */
export function SegmentForm({ segment, currency, currencies = [], defaults, onSave, onSaveAndDraw, onCancel }: Props) {
  const [fareCurrency, setFareCurrency] = useState(segment?.fare?.currency ?? currency)
  const choices = [...new Set([...currencies, fareCurrency])]
  const [mode, setMode] = useState<SegmentMode>(segment?.mode ?? 'walk')
  const [lineName, setLineName] = useState(segment?.lineName ?? '')
  const [operator, setOperator] = useState(segment?.operator ?? '')
  const [fromName, setFromName] = useState(segment?.fromName ?? defaults?.fromName ?? '')
  const [toName, setToName] = useState(segment?.toName ?? defaults?.toName ?? '')
  const [minutes, setMinutes] = useState(segment?.durationMinutes?.toString() ?? '')
  const [fare, setFare] = useState(segment?.fare?.amount.toString() ?? '')
  const [notes, setNotes] = useState(segment?.notes ?? '')
  const [color, setColor] = useState(segment?.color)

  function submit(e: FormEvent) {
    e.preventDefault()
    // Which button submitted the form decides whether drawing starts afterwards.
    const draw = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draw'
    const trimmedLine = lineName.trim() || undefined
    const fareAmount = toNumber(fare)
    const save = draw && onSaveAndDraw ? onSaveAndDraw : onSave
    save({
      path: [],
      ...segment,
      id: segment?.id ?? crypto.randomUUID(),
      mode,
      lineName: mode === 'walk' ? undefined : trimmedLine,
      operator: operator.trim() || undefined,
      fromName: fromName.trim() || undefined,
      toName: toName.trim() || undefined,
      durationMinutes: toNumber(minutes),
      fare: fareAmount != null ? { amount: fareAmount, currency: fareCurrency } : undefined,
      notes: notes.trim() || undefined,
      color: mode === 'walk' ? undefined : color,
      // Edited names replace the translated ones; drop originals that no longer apply.
      originalNames:
        segment?.originalNames && trimmedLine === segment.lineName && fromName === segment.fromName && toName === segment.toName
          ? segment.originalNames
          : undefined,
    })
  }

  return (
    <form className="segment-form" onSubmit={submit}>
      <label>
        {t('Mode')}
        <select value={mode} onChange={(e) => setMode(e.target.value as SegmentMode)}>
          {MODES.map((m) => (
            <option key={m} value={m}>
              {MODE_LABEL[m]}
            </option>
          ))}
        </select>
      </label>
      {mode !== 'walk' && (
        <div className="row wrap">
          <label>
            {t('Line')}
            <input value={lineName} onChange={(e) => setLineName(e.target.value)} placeholder={t('Ginza Line, bus 7…')} />
          </label>
          <label>
            {t('Operator')}
            <input value={operator} onChange={(e) => setOperator(e.target.value)} placeholder={t('Tokyo Metro')} />
          </label>
        </div>
      )}
      {mode !== 'walk' && (
        <div className="field-label">
          {t('Line color')}
          <LineColorPicker mode={mode} color={color} onChange={setColor} />
        </div>
      )}
      <div className="row wrap">
        <label>
          {t('From')}
          <input value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder={t('Stop or street')} />
        </label>
        <label>
          {t('To')}
          <input value={toName} onChange={(e) => setToName(e.target.value)} placeholder={t('Stop or street')} />
        </label>
      </div>
      <div className="row wrap">
        <label>
          {t('Minutes')}
          <input type="number" min="0" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <label>
          {mode === 'taxi' || mode === 'car' ? t('Cost for the car ({code})', { code: fareCurrency }) : t('Cost per person ({code})', { code: fareCurrency })}
          <input type="number" min="0" inputMode="decimal" value={fare} onChange={(e) => setFare(e.target.value)} />
        </label>
        {choices.length > 1 && (
          <label>
            {t('Currency')}
            <select value={fareCurrency} onChange={(e) => setFareCurrency(e.target.value)}>
              {choices.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label>
        {t('Notes')}
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Platform, car to board, tips…')} />
      </label>
      <div className="row wrap">
        <button type="submit" className="primary">
          {t('Save segment')}
        </button>
        {onSaveAndDraw && (
          <button type="submit" value="draw">
            Save &amp; draw on map
          </button>
        )}
        <button type="button" onClick={onCancel}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  )
}

function toNumber(text: string): number | undefined {
  const value = Number(text)
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 ? value : undefined
}
