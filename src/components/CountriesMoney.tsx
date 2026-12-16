import { useState } from 'react'
import { COUNTRIES, countryName, CURRENCIES, currencyName } from '../data/countries'
import {
  addCountry,
  addCurrencies,
  goAbroad,
  refreshRates,
  removeCountry,
  removeCurrency,
  setDisplayCurrency,
  setMainCurrency,
  setRate,
  stayAtHome,
} from '../db/currencies'
import type { Trip, TripCurrency } from '../db/model'
import { formatDay } from '../dates'
import { formatMoney } from '../format'
import { tripCurrencies } from '../money/currencies'
import { hasPublishedRate } from '../money/rates'
import { useOnline } from '../useOnline'
import { Icon } from './Icon'
import { t } from '../i18n/t'

/**
 * Trip settings → "Countries & money" (User's choice D from a mock, 2026-10-28): in my country / abroad, "my
 * money" (where totals are shown), the countries, and abroad each currency with its rate (today's ECB rate filled
 * in, editable) and a quick check ("¥1,000 → R$34").
 */
export function CountriesMoney({ trip }: { trip: Trip }) {
  const currencies = tripCurrencies(trip)
  const [abroad, setAbroad] = useState(currencies.length > 0)
  const [busy, setBusy] = useState(false)
  const [addingCurrency, setAddingCurrency] = useState(false)
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await task()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="countries-money" aria-label={t('Countries and money')}>
      <h3>{t('Countries & money')}</h3>
      <div className="segmented" role="radiogroup" aria-label={t('Where')}>
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            role="radio"
            aria-checked={abroad === value}
            className={abroad === value ? 'active' : ''}
            onClick={() => {
              setAbroad(value)
              void run(() => (value ? goAbroad(trip.id) : stayAtHome(trip.id)))
            }}
          >
            {value ? t('Abroad') : t('In my country')}
          </button>
        ))}
      </div>

      <label>
        {t('My money')}
        <select value={trip.displayCurrency} onChange={(e) => void run(() => setDisplayCurrency(trip.id, e.target.value))}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c} · {currencyName(c)}
            </option>
          ))}
        </select>
      </label>

      <div>
        <p className="field-label">{t('Where')}</p>
        <CountryPicker
          selected={trip.countries ?? []}
          onAdd={(code) => void run(() => addCountry(trip.id, code, abroad))}
          onRemove={(code) => void run(() => removeCountry(trip.id, code))}
        />
        <p className="muted small">{t('Place searches find these countries first.')}</p>
      </div>

      {abroad ? (
        <>
          {currencies.map((c) => (
            <CurrencyCard key={c.code} trip={trip} currency={c} main={c.code === trip.baseCurrency} several={currencies.length > 1} />
          ))}
          {currencies.length === 0 && <p className="muted small">{t('Add the countries you\'re going to: their currencies come with them.')}</p>}
          <AddCurrency trip={trip} open={addingCurrency} setOpen={setAddingCurrency} onAdd={(code) => void run(() => addCurrencies(trip.id, [code]))} />
        </>
      ) : (
        <>
          <p className="countries-money-ok">
            <Icon name="check" size={16} /> {t('Everything in {currency}: no conversion.', { currency: trip.displayCurrency })}
          </p>
          <p className="muted small">
            {t('Paying something in another currency?')}{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                setAbroad(true)
                setAddingCurrency(true)
              }}
            >
              {t('Add a currency')}
            </button>
          </p>
        </>
      )}
      {busy && <p className="muted small">{t('Saving…')}</p>}
    </section>
  )
}

/** One currency abroad: ★ main, its rate to "my money" (today's or typed), and what amounts become. */
function CurrencyCard({ trip, currency, main, several }: { trip: Trip; currency: TripCurrency; main: boolean; several: boolean }) {
  const online = useOnline()
  const [typing, setTyping] = useState<string | null>(null)
  const [fetching, setFetching] = useState(false)
  const [failed, setFailed] = useState(false)
  const display = trip.displayCurrency
  const published = hasPublishedRate(currency.code, display)
  const typed = typing != null ? Number(typing.replace(',', '.')) : currency.rate
  const preview = Number.isFinite(typed) && typed > 0 ? typed : 0

  const commit = (text: string) => {
    setTyping(null)
    const rate = Number(text.replace(',', '.'))
    if (text.trim() !== '' && Number.isFinite(rate) && rate > 0 && rate !== currency.rate) void setRate(trip.id, currency.code, rate)
  }
  const fetchToday = async () => {
    setFetching(true)
    setFailed(false)
    setFailed(!(await refreshRates(trip.id, [currency.code])))
    setFetching(false)
  }

  return (
    <div className="currency-card">
      <div className="currency-card-top">
        <strong>{currency.code}</strong>
        <span className="muted small">{currencyName(currency.code)}</span>
        <span className="currency-card-tools">
          {main ? (
            <span className="currency-main" title={t('New prices start in this currency')}>
              <Icon name="star" size={13} filled /> {t('Main')}
            </span>
          ) : (
            <button type="button" className="link small" onClick={() => void setMainCurrency(trip.id, currency.code)}>
              {t('Make main')}
            </button>
          )}
          {several && (
            <button type="button" className="ghost icon-button" aria-label={t('Remove {name}', { name: currency.code })} onClick={() => void removeCurrency(trip.id, currency.code)}>
              <Icon name="close" size={15} />
            </button>
          )}
        </span>
      </div>
      <label className="currency-rate">
        1 {currency.code} =
        <input
          // A rate fetched or saved elsewhere replaces what the field shows.
          key={`${currency.rate}|${currency.rateDate ?? ''}`}
          inputMode="decimal"
          placeholder={t('Rate')}
          defaultValue={currency.rate > 0 ? String(currency.rate) : ''}
          onChange={(e) => setTyping(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {display}
      </label>
      <p className="muted small currency-source">
        {currency.rateDate ? t('ECB rate of {date}', { date: formatDay(currency.rateDate) }) : currency.rate > 0 ? t('Typed by you') : t('No rate yet')}
        {published ? (
          online && (
            <>
              {' · '}
              <button type="button" className="link small" disabled={fetching} onClick={() => void fetchToday()}>
                {fetching ? t('Getting it…') : currency.rateDate ? t('Update') : t("Use today's rate")}
              </button>
            </>
          )
        ) : (
          <> {t('· the European Central Bank doesn\'t publish it: type it')}</>
        )}
        {failed && <span className="error"> {t('· couldn\'t get it now')}</span>}
      </p>
      {preview > 0 && <p className="currency-check small">{rateCheck(currency.code, display, preview)}</p>}
    </div>
  )
}

/** "¥1,000 → R$34 · ¥10,000 → R$337": round amounts that give at least 10 in "my money". */
function rateCheck(code: string, display: string, rate: number): string {
  let sample = 1
  while (sample * rate < 10 && sample < 1e9) sample *= 10
  const pair = (amount: number) => `${formatMoney({ amount, currency: code })} → ${formatMoney({ amount: Math.round(amount * rate), currency: display })}`
  return `${pair(sample)} · ${pair(sample * 10)}`
}

function AddCurrency({ trip, open, setOpen, onAdd }: { trip: Trip; open: boolean; setOpen: (open: boolean) => void; onAdd: (code: string) => void }) {
  const used = new Set([trip.displayCurrency, ...tripCurrencies(trip).map((c) => c.code)])
  if (!open) {
    return (
      <button type="button" className="link small countries-money-add" onClick={() => setOpen(true)}>
        <Icon name="plus" size={14} /> {t('Add a currency')}
      </button>
    )
  }
  return (
    <label>
      {t('Add a currency')}
      <select
        autoFocus
        value=""
        onChange={(e) => {
          if (e.target.value) onAdd(e.target.value)
          setOpen(false)
        }}
        onBlur={() => setOpen(false)}
      >
        <option value="">{t('Choose…')}</option>
        {CURRENCIES.filter((c) => !used.has(c)).map((c) => (
          <option key={c} value={c}>
            {c} · {currencyName(c)}
          </option>
        ))}
      </select>
    </label>
  )
}

/** The trip's countries as chips, with "+ Country" opening a search by name. */
export function CountryPicker({ selected, onAdd, onRemove }: { selected: string[]; onAdd: (code: string) => void; onRemove: (code: string) => void }) {
  const [query, setQuery] = useState<string | null>(null)
  // The result ↑ ↓ move to (Enter adds it); back to the first one whenever the text changes.
  const [active, setActive] = useState(0)
  // Accents ignored ("japao" finds Japão).
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const text = fold(query?.trim() ?? '')
  const matches = text
    ? COUNTRIES.filter((c) => !selected.includes(c.code) && fold(c.name).includes(text))
        .sort((a, b) => Number(fold(b.name).startsWith(text)) - Number(fold(a.name).startsWith(text)))
        .slice(0, 6)
    : []
  const add = (code: string) => {
    onAdd(code)
    setQuery(null)
    setActive(0)
  }
  const current = Math.min(active, Math.max(0, matches.length - 1))
  return (
    <div className="country-picker">
      <div className="chip-row">
        {selected.map((code) => (
          <span key={code} className="country-chip">
            {countryName(code)}
            <button type="button" aria-label={t('Remove {name}', { name: countryName(code) })} onClick={() => onRemove(code)}>
              <Icon name="close" size={13} />
            </button>
          </span>
        ))}
        {query == null && (
          <button type="button" className="country-chip add" onClick={() => setQuery('')}>
            <Icon name="plus" size={13} /> {t('Country')}
          </button>
        )}
      </div>
      {query != null && (
        <div className="country-search">
          <input
            autoFocus
            value={query}
            placeholder={t('Country name (e.g. Japan)')}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            role="combobox"
            aria-expanded={matches.length > 0}
            aria-controls="country-results"
            aria-activedescendant={matches[current] ? `country-${matches[current].code}` : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                // Only the search closes, not a sheet around it.
                e.preventDefault()
                e.stopPropagation()
                setQuery(null)
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                if (matches.length) setActive((current + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length)
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                if (matches[current]) add(matches[current].code)
              }
            }}
          />
          {matches.length > 0 && (
            <ul className="country-results" id="country-results" role="listbox">
              {matches.map((c, i) => (
                <li key={c.code} id={`country-${c.code}`} role="option" aria-selected={i === current}>
                  <button
                    type="button"
                    className={i === current ? 'active' : undefined}
                    tabIndex={-1}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => add(c.code)}
                  >
                    {c.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="link small" onClick={() => setQuery(null)}>
            {t('Cancel')}
          </button>
        </div>
      )}
    </div>
  )
}
