import { countryName } from './countries'
import { addDays } from './geo'
import type { Budget, Cat, Step, Trip } from './types'

/** Jour d'arrivée (0 = jour du départ) de chaque étape. */
export function arrivals(steps: Step[]) {
  let d = 0
  return steps.map((s) => {
    const a = d
    d += s.nights
    return a
  })
}

export const stepColor = (i: number) => `hsl(${(i * 47) % 360} 70% 42%)`
export const stepTint = (i: number) => `hsl(${(i * 47) % 360} 80% 90%)`

/** Pays du voyage, dans l'ordre de l'itinéraire, puis ceux ajoutés à la main qui n'ont pas encore de ville. */
export function countriesOf(trip: Trip) {
  const out: { name: string; code?: string; nights: number; steps: Step[] }[] = []
  for (const s of trip.steps) {
    let c = out.find((x) => (s.countryCode && x.code ? x.code === s.countryCode : x.name === s.country))
    if (!c) out.push((c = { name: s.country, code: s.countryCode, nights: 0, steps: [] }))
    c.code ??= s.countryCode
    c.nights += s.nights
    c.steps.push(s)
  }
  for (const code of trip.countries ?? []) if (!out.some((x) => x.code === code)) out.push({ name: countryName(code) ?? code, code, nights: 0, steps: [] })
  return out
}

export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const dayDate = (trip: Trip, day: number) => addDays(trip.startDate, day)
export const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 864e5)

export const emptyBudget = (): Budget => ({ currency: 'EUR', countries: {}, extras: [] })

export interface Line {
  planned: number
  paid: number
}
export type Totals = Record<Cat, Line>
const zero = (): Totals => ({ lodging: l(), food: l(), transport: l(), activities: l(), misc: l() })
const l = (): Line => ({ planned: 0, paid: 0 })

/** Convertit au taux du jour ; sans taux connu, le montant est laissé tel quel. */
export function convert(amount: number, from: string | undefined, to: string, rates?: Record<string, number>) {
  if (!from || from === to || !rates?.[from] || !rates?.[to]) return amount
  return (amount / rates[from]) * rates[to]
}

/** Prévisionnel par pays : budgets journaliers × nuits, remplacés par les prix réels saisis dans l'itinéraire. */
export function forecast(trip: Trip, rates?: Record<string, number>) {
  const b = trip.budget ?? emptyBudget()
  const conv = (amount: number, cur?: string) => convert(amount, cur, b.currency, rates)
  const rows = countriesOf(trip).map((c) => ({ ...c, totals: zero() }))
  const other = { name: 'Hors pays', code: undefined as string | undefined, nights: 0, steps: [] as Step[], totals: zero() }
  const add = (t: Totals, cat: Cat, amount: number, paid: boolean) => {
    t[cat].planned += amount
    if (paid) t[cat].paid += amount
  }
  for (const r of rows) {
    const cb = b.countries[r.name] ?? {}
    for (const s of r.steps) {
      if (s.lodging?.pricePerNight != null) add(r.totals, 'lodging', conv(s.lodging.pricePerNight * s.nights, s.lodging.currency), s.lodging.booked)
      else add(r.totals, 'lodging', (cb.lodging ?? 0) * s.nights, false)
      if (s.ticket?.price != null) add(r.totals, 'transport', conv(s.ticket.price, s.ticket.currency), s.ticket.booked)
      for (const w of s.wishlist ?? []) if (w.price != null) add(r.totals, 'activities', conv(w.price, w.currency), !!w.booked)
      for (const cat of ['food', 'misc'] as const) add(r.totals, cat, (cb[cat] ?? 0) * s.nights, false)
    }
    // Le budget activités du pays sert d'enveloppe : les prix saisis s'imputent dessus, puis le dépassent
    r.totals.activities.planned = Math.max(r.totals.activities.planned, (cb.activities ?? 0) * r.nights)
  }
  for (const e of b.extras) {
    const r = rows.find((x) => x.name === e.country) ?? other
    add(r.totals, e.category, conv(e.amount || 0, e.currency), e.paid)
  }
  if (b.extras.some((e) => !rows.some((r) => r.name === e.country))) rows.push(other)
  return rows
}

export const sumLine = (t: Totals): Line =>
  Object.values(t).reduce((a, x) => ({ planned: a.planned + x.planned, paid: a.paid + x.paid }), { planned: 0, paid: 0 })
