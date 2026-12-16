// Translation of the screen's texts (User, 2026-12-16). The code and its texts stay in English (the source); each
// other language has a dictionary keyed by the English text (`pt-BR.ts`, `es.ts`). A text missing from a dictionary
// shows in English. Only the chosen language's dictionary is loaded (top-level await: modules that call `t` while
// loading wait for it).
//
//   t('Add an estimate')
//   t('{n} of {m} booked', { n: 2, m: 5 })      placeholders in braces
//   tn(count, '{n} place', '{n} places')        singular / plural (Portuguese and Spanish: 1 is singular, 0 plural)
//   tc('nav', 'Settings')                       the same English word translated another way in one place
//                                               (dictionary key "nav|Settings"; falls back to "Settings")

import { LANGUAGE } from './language'

export type Vars = Record<string, string | number>

const dictionary: Readonly<Record<string, string>> =
  LANGUAGE === 'pt-BR' ? (await import('./pt-BR')).default : LANGUAGE === 'es' ? (await import('./es')).default : {}

function fill(text: string, vars?: Vars): string {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all))
}

/** The text in the app's language. */
export function t(text: string, vars?: Vars): string {
  return fill(dictionary[text] ?? text, vars)
}

/** Singular or plural by `n` (also given to the text as {n}). */
export function tn(n: number, one: string, other: string, vars?: Vars): string {
  return t(n === 1 ? one : other, { n, ...vars })
}

/** A text translated differently in one context (a short label in the bottom bar…). */
export function tc(context: string, text: string, vars?: Vars): string {
  return fill(dictionary[`${context}|${text}`] ?? dictionary[text] ?? text, vars)
}
