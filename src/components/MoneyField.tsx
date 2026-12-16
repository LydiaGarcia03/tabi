import type { Trip } from '../db/model'
import { t } from '../i18n/t'
import { currencyChoices } from '../money/currencies'

/**
 * An amount typed in a row of the Budget's estimates ("BRL [ 600 ]"): the currency is a small button that switches
 * among the trip's currencies (User, 2026-12-16), like the category sheet's. Fills its cell, so the fields of a row
 * line up with the amounts above them.
 */
export function MoneyField({
  trip,
  value,
  onChange,
  currency,
  onCurrency,
  label,
  placeholder,
  autoFocus,
}: {
  trip: Trip
  value: string
  onChange: (value: string) => void
  currency: string
  onCurrency: (currency: string) => void
  label: string
  placeholder?: string
  autoFocus?: boolean
}) {
  const currencies = [...new Set([trip.displayCurrency, ...currencyChoices(trip, currency)])]
  return (
    <span className="money-input">
      {currencies.length > 1 ? (
        <button
          type="button"
          className="money-input-currency"
          title={t('Change the currency')}
          aria-label={t('Currency: {code}. Change it', { code: currency })}
          onClick={() => onCurrency(currencies[(currencies.indexOf(currency) + 1) % currencies.length])}
        >
          {currency}
        </button>
      ) : (
        <span className="money-input-currency">{currency}</span>
      )}
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        onFocus={autoFocus ? (e) => e.currentTarget.select() : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  )
}
